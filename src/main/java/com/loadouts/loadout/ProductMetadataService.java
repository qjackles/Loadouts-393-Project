package com.loadouts.loadout;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.*;
import java.math.BigDecimal;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import javax.net.ssl.*;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Service;

/** An isolated, bounded public-page reader. It never touches product persistence. */
@Service
public class ProductMetadataService {
  private static final int MAX_HTML=1_000_000;
  private static final Pattern META=Pattern.compile("(?is)<meta\\b([^>]*?)\\s*/?>");
  private static final Pattern SCRIPT=Pattern.compile("(?is)<script\\b([^>]*?)>(.*?)</script\\s*>");
  private static final Pattern ATTR=Pattern.compile("(?is)([\\w:-]+)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))");
  private final ObjectMapper mapper;
  private final ThreadPoolExecutor workers=new ThreadPoolExecutor(2,4,30,TimeUnit.SECONDS,
      new ArrayBlockingQueue<>(16), task->{Thread t=new Thread(task,"product-metadata");t.setDaemon(true);return t;},
      new ThreadPoolExecutor.AbortPolicy());
  public ProductMetadataService(ObjectMapper mapper) { this.mapper=mapper; }
  @PreDestroy public void shutdown(){workers.shutdownNow();}

  public record Preview(String status, String name, String store, BigDecimal price, String imageUrl,
      String url, List<String> missingFields, String message) {}
  record Fields(String name,String store,BigDecimal price,String imageUrl) {}
  private record Page(String html,URI uri) {}
  private static final class Unsupported extends Exception { Unsupported(String message){super(message);} }

  public Preview retrieve(String input) {
    URI original;
    try { original=validate(input); }
    catch (IllegalArgumentException e) { return result("unsupported",new Fields(null,null,null,null),input,
        "Enter a public http or https product URL to retrieve details."); }
    try {
      Future<Fields> work=workers.submit(()->{Page page=fetch(original);return parse(page.html(),page.uri());});
      Fields fields;
      try { fields=work.get(8,TimeUnit.SECONDS); }
      catch (TimeoutException e) {work.cancel(true);throw e;}
      String status=fields.name()==null && fields.store()==null && fields.price()==null && fields.imageUrl()==null
          ? "unsupported" : missing(fields).isEmpty()?"success":"partial";
      String message=switch(status) {
        case "success" -> "Details found. Review and edit them before saving. Price is a snapshot from the page.";
        case "partial" -> "Some details were found. Fill in the missing fields and review the price before saving.";
        default -> "This page did not expose supported product details. Enter them manually.";
      };
      return result(status,fields,input,message);
    } catch (TimeoutException e) {
      return result("timeout",new Fields(null,null,null,null),input,"The store took too long to respond. Enter details manually or try again.");
    } catch (ExecutionException e) {
      Throwable cause=e.getCause();
      if(cause instanceof Unsupported unsupported)return result("unsupported",new Fields(null,null,null,null),input,unsupported.getMessage());
      if(cause instanceof SocketTimeoutException)return result("timeout",new Fields(null,null,null,null),input,"The store took too long to respond. Enter details manually or try again.");
      return result("failed",new Fields(null,null,null,null),input,"Could not retrieve details from this store. Enter them manually.");
    } catch (Exception e) {
      return result("failed",new Fields(null,null,null,null),input,"Could not retrieve details from this store. Enter them manually.");
    }
  }

  private static Preview result(String status,Fields f,String url,String message) {
    return new Preview(status,f.name(),f.store(),f.price(),f.imageUrl(),url,missing(f),message);
  }
  private static List<String> missing(Fields f) {
    List<String> m=new ArrayList<>();
    if(f.name()==null)m.add("name"); if(f.store()==null)m.add("store");
    if(f.price()==null)m.add("price"); if(f.imageUrl()==null)m.add("imageUrl");
    return m;
  }
  private static URI validate(String value) {
    if(value==null || value.isBlank() || value.length()>2048)throw new IllegalArgumentException();
    URI uri;
    try { uri=URI.create(value.strip()); } catch (Exception e) { throw new IllegalArgumentException(); }
    if(!Set.of("http","https").contains(uri.getScheme()==null?"":uri.getScheme().toLowerCase(Locale.ROOT))
        || uri.getHost()==null || uri.getHost().isBlank() || uri.getRawUserInfo()!=null || uri.getRawFragment()!=null
        || uri.getPort()>65535 || uri.getPort()==0)throw new IllegalArgumentException();
    return uri;
  }
  private static InetAddress publicAddress(URI uri) throws IOException, Unsupported {
    String host=uri.getHost();
    if(host.equalsIgnoreCase("localhost") || host.toLowerCase(Locale.ROOT).endsWith(".localhost")
        || host.toLowerCase(Locale.ROOT).endsWith(".local"))throw new Unsupported("Private network links are not supported. Enter details manually.");
    InetAddress[] addresses=InetAddress.getAllByName(host);
    if(addresses.length==0)throw new Unsupported("This product host could not be resolved. Enter details manually.");
    for(InetAddress a:addresses) {
      byte[] b=a.getAddress();
      if(a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress()
          || a.isMulticastAddress() || (b.length==16 && (b[0]&0xfe)==0xfc)
          || (b.length==4 && ((b[0]&255)==0 || (b[0]&255)>=224)))
        throw new Unsupported("Private network links are not supported. Enter details manually.");
    }
    return addresses[0];
  }
  private static Page fetch(URI original) throws IOException, Unsupported {
    URI current=original;
    for(int redirect=0;redirect<=3;redirect++) {
      InetAddress address=publicAddress(current);
      int port=current.getPort()>0?current.getPort():current.getScheme().equalsIgnoreCase("https")?443:80;
      Socket raw=new Socket();
      raw.connect(new InetSocketAddress(address,port),3000);
      raw.setSoTimeout(4000);
      try(Socket socket=tls(raw,current)) {
        String target=current.getRawPath()==null || current.getRawPath().isEmpty()?"/":current.getRawPath();
        if(current.getRawQuery()!=null)target+="?"+current.getRawQuery();
        String host=current.getHost()+(current.getPort()>0?":"+port:"");
        String request="GET "+target+" HTTP/1.1\r\nHost: "+host+"\r\nUser-Agent: LoadoutsMetadataPreview/1.0\r\nAccept: text/html,application/xhtml+xml\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n";
        socket.getOutputStream().write(request.getBytes(StandardCharsets.US_ASCII));
        socket.getOutputStream().flush();
        BufferedInputStream in=new BufferedInputStream(socket.getInputStream());
        String line=readLine(in);
        if(line==null || !line.matches("HTTP/1\\.[01] [0-9]{3}.*"))throw new IOException("Invalid response");
        int code=Integer.parseInt(line.substring(9,12));
        Map<String,String> headers=new HashMap<>();
        while((line=readLine(in))!=null && !line.isEmpty()) {
          int colon=line.indexOf(':'); if(colon>0)headers.put(line.substring(0,colon).toLowerCase(Locale.ROOT),line.substring(colon+1).strip());
        }
        if(code>=300 && code<400) {
          String location=headers.get("location");
          if(location==null || redirect==3)throw new Unsupported("This store redirects too many times. Enter details manually.");
          try { current=validate(current.resolve(location).toString()); }
          catch (IllegalArgumentException e) { throw new Unsupported("This store redirects to an unsupported link. Enter details manually."); }
          continue;
        }
        if(code==401 || code==403 || code==429)throw new Unsupported("This store restricts automated access. Enter details manually.");
        if(code<200 || code>=300)throw new Unsupported("The store did not provide a public product page. Enter details manually.");
        String type=headers.getOrDefault("content-type","").toLowerCase(Locale.ROOT);
        if(!type.startsWith("text/html") && !type.startsWith("application/xhtml+xml"))
          throw new Unsupported("This link does not provide an HTML product page. Enter details manually.");
        InputStream body="chunked".equalsIgnoreCase(headers.get("transfer-encoding"))?new Chunked(in):in;
        byte[] bytes=body.readNBytes(MAX_HTML+1);
        if(bytes.length>MAX_HTML)throw new Unsupported("This page is too large to preview. Enter details manually.");
        return new Page(new String(bytes,StandardCharsets.UTF_8),current);
      }
    }
    throw new IOException("Redirect limit");
  }
  private static Socket tls(Socket raw,URI uri) throws IOException {
    if(uri.getScheme().equalsIgnoreCase("http"))return raw;
    SSLSocket ssl=(SSLSocket)((SSLSocketFactory)SSLSocketFactory.getDefault()).createSocket(raw,uri.getHost(),raw.getPort(),true);
    SSLParameters params=ssl.getSSLParameters();
    params.setEndpointIdentificationAlgorithm("HTTPS");
    ssl.setSSLParameters(params);
    ssl.startHandshake();
    return ssl;
  }
  private static String readLine(InputStream in) throws IOException {
    ByteArrayOutputStream out=new ByteArrayOutputStream(); int c;
    while((c=in.read())!=-1 && c!='\n') {
      if(out.size()>8192)throw new IOException("Header too long");
      if(c!='\r')out.write(c);
    }
    return c==-1 && out.size()==0?null:out.toString(StandardCharsets.ISO_8859_1);
  }
  private static final class Chunked extends InputStream {
    private final InputStream in; private int remaining=0; private boolean ended=false;
    Chunked(InputStream in){this.in=in;}
    @Override public int read() throws IOException {
      if(ended)return -1;
      if(remaining==0) {
        String size=readLine(in); if(size==null)throw new EOFException();
        try { remaining=Integer.parseInt(size.split(";",2)[0].strip(),16); }
        catch(NumberFormatException e){throw new IOException("Invalid chunk",e);}
        if(remaining==0){ended=true;return -1;}
      }
      int b=in.read(); if(b<0)throw new EOFException(); remaining--;
      if(remaining==0){in.read();in.read();}
      return b;
    }
  }

  Fields parse(String html,URI page) {
    Map<String,String> meta=new HashMap<>(); List<JsonNode> products=new ArrayList<>();
    Matcher tags=META.matcher(html);
    while(tags.find()) {
      Map<String,String> attrs=attributes(tags.group(1));
      String key=attrs.getOrDefault("property",attrs.get("name"));
      if(key!=null && attrs.get("content")!=null)meta.putIfAbsent(key.toLowerCase(Locale.ROOT),attrs.get("content"));
    }
    tags=SCRIPT.matcher(html);
    while(tags.find()) {
      Map<String,String> attrs=attributes(tags.group(1));
      if("application/ld+json".equalsIgnoreCase(attrs.get("type"))) {
        try { findProducts(mapper.readTree(tags.group(2)),products); } catch(Exception ignored) { /* malformed store metadata */ }
      }
    }
    JsonNode product=products.isEmpty()?null:products.get(0);
    JsonNode offer=product==null?null:product.path("offers");
    if(offer!=null && offer.isArray())offer=offer.isEmpty()?null:offer.get(0);
    String name=first(text(product,"name"),meta.get("og:title"),meta.get("twitter:title"));
    String store=first(text(product==null?null:product.path("seller"),"name"),
        text(offer==null?null:offer.path("seller"),"name"),meta.get("og:site_name"));
    String image=first(image(product),meta.get("og:image"),meta.get("twitter:image"));
    BigDecimal price=price(offer==null?null:offer.path("price"),offer==null?null:offer.path("priceCurrency"));
    if(price==null)price=price(meta.get("product:price:amount"),meta.get("product:price:currency"));
    return new Fields(limit(name,120),limit(store,120),price,safeImage(image,page));
  }
  private static Map<String,String> attributes(String tag) {
      Map<String,String> attrs=new HashMap<>(); Matcher a=ATTR.matcher(tag);
      while(a.find())attrs.put(a.group(1).toLowerCase(Locale.ROOT),decode(a.group(2)!=null?a.group(2):a.group(3)!=null?a.group(3):a.group(4)));
      return attrs;
  }
  private static void findProducts(JsonNode node,List<JsonNode> out) {
    if(node==null || node.isNull())return;
    if(node.isArray()){node.forEach(n->findProducts(n,out));return;}
    if(!node.isObject())return;
    JsonNode type=node.path("@type");
    if(type.asText("").equalsIgnoreCase("Product") || (type.isArray() && type.toString().toLowerCase(Locale.ROOT).contains("product")))out.add(node);
    findProducts(node.path("@graph"),out);
  }
  private static String text(JsonNode node,String field) {
    if(node==null || node.isMissingNode())return null;
    JsonNode value=node.path(field); return value.isTextual()?value.asText():null;
  }
  private static String image(JsonNode product) {
    if(product==null)return null;
    JsonNode image=product.path("image");
    if(image.isArray())image=image.isEmpty()?null:image.get(0);
    return image==null?null:image.isTextual()?image.asText():text(image,"url");
  }
  private static BigDecimal price(JsonNode amount,JsonNode currency) {
    return price(amount==null?null:amount.asText(null),currency==null?null:currency.asText(null));
  }
  private static BigDecimal price(String amount,String currency) {
    if(amount==null || currency==null || !currency.equalsIgnoreCase("USD"))return null;
    try { BigDecimal n=new BigDecimal(amount.strip());
      return n.signum()>=0 && n.compareTo(new BigDecimal("9999999999.99"))<=0 && n.stripTrailingZeros().scale()<=2?n:null;
    } catch(Exception e){return null;}
  }
  private static String safeImage(String value,URI page) {
    if(value==null)return null;
    try { URI uri=validate(page.resolve(value).toString()); publicAddress(uri); return uri.toString(); }
    catch(Exception e){return null;}
  }
  private static String first(String... values) {
    for(String v:values)if(v!=null && !v.isBlank())return v.strip(); return null;
  }
  private static String limit(String value,int max){return value!=null && value.length()<=max?value:null;}
  private static String decode(String s){return s.replace("&quot;","\"").replace("&#39;","'").replace("&amp;","&").replace("&lt;","<").replace("&gt;",">");}
}
