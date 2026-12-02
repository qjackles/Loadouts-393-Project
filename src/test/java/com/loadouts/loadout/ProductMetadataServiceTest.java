package com.loadouts.loadout;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ProductMetadataServiceTest {
  private final ProductMetadataService service=new ProductMetadataService(new ObjectMapper());

  @Test void structuredProductAndOfferTakePriorityOverOpenGraph() {
    String html="""
      <html><head>
      <meta property="og:title" content="Generic title">
      <meta property="og:site_name" content="Store Name">
      <meta property="og:image" content="https://127.0.0.1/private.png">
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product",
        "name":"Trail Pack","image":"/pack.jpg","offers":{"@type":"Offer","price":"49.95","priceCurrency":"USD"}}
      </script></head></html>
      """;
    var fields=service.parse(html,URI.create("https://93.184.216.34/item"));
    assertEquals("Trail Pack",fields.name());
    assertEquals("Store Name",fields.store());
    assertEquals("49.95",fields.price().toString());
    assertEquals("https://93.184.216.34/pack.jpg",fields.imageUrl());
  }

  @Test void unsupportedCurrencyAndPrivateDestinationsDoNotPopulatePrice() {
    var fields=service.parse("<meta property='og:title' content='Tent'>"
        +"<meta property='product:price:amount' content='20.00'>"
        +"<meta property='product:price:currency' content='EUR'>",URI.create("https://example.com/tent"));
    assertEquals("Tent",fields.name());
    assertNull(fields.price());
    assertEquals("unsupported",service.retrieve("http://127.0.0.1/admin").status());
    assertEquals("unsupported",service.retrieve("file:///etc/passwd").status());
  }
}
