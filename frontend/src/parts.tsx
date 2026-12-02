import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Bookmark, ExternalLink, Heart, Layers } from 'lucide-react';
import { api, ApiError, byId, message, usd, type Community, type Feedback, type Loadout, type Product, type ProductFields, type ProductMetadataPreview } from './api';

export function useData<T>(url: string | null, revision = 0) {
  const [state, set] = useState<{ data: T | null; error: string; loading: boolean }>({ data: null, error: '', loading: true });
  useEffect(() => {
    if (!url) { set({ data: null, error: '', loading: false }); return; }
    const control = new AbortController();
    set({ data: null, error: '', loading: true });
    api<T>(url, 'GET', undefined, control.signal).then(data => {
      if (!control.signal.aborted) set({ data, error: '', loading: false });
    }).catch(error => {
      if (!control.signal.aborted) set({ data: null, error: message(error), loading: false });
    });
    return () => control.abort();
  }, [url, revision]);
  return state;
}
export function ErrorText({ text }: { text: string }) {
  return text ? <p className="error" role="alert">{text}</p> : null;
}
export function Price({ loadout }: { loadout: Loadout }) {
  if (loadout.knownTotal === null) return <span className="price">No prices available</span>;
  return <span className="price">{loadout.missingPriceCount ? 'Known subtotal' : 'Total'}: {usd(loadout.knownTotal)}
    {loadout.missingPriceCount > 0 && <small>{loadout.missingPriceCount} product {loadout.missingPriceCount === 1 ? 'price' : 'prices'} missing</small>}</span>;
}
export function Cards({ items, empty }: { items: Loadout[]; empty: string }) {
  if (!items.length) return <div className="empty"><Layers size={28}/><p>{empty}</p></div>;
  return <div className="grid">{items.map((item,i) => <a className="loadout-card" key={item.id} href={'#loadout/'+item.id}>
    <div className={'card-art color-'+i%4}><Layers size={52} strokeWidth={1}/><span>{item.category || 'Collection'}</span><span className="card-arrow"><ArrowUpRight size={18}/></span></div>
    <div className="card-info"><span className="tiny-tag">{item.draft ? 'Draft' : !item.publiclyVisible ? 'Private' : item.category || 'Uncategorized'}</span>
      <h3>{item.title}</h3><p>{item.description || 'No description provided.'}</p>
      <Price loadout={item}/><div className="card-meta">by {item.ownerUsername}</div>
    </div></a>)}</div>;
}
export const emptyProduct: ProductFields = { name:'', url:null, note:null, store:null, price:null, availability:null, imageUrl:null };
export function ProductMetadataLookup({ value, change }: { value: ProductFields; change: (value: ProductFields) => void }) {
  const [preview,setPreview]=useState<ProductMetadataPreview|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  async function retrieve() {
    if(!value.url?.trim()) { setError('Paste a product link first.'); return; }
    setError(''); setPreview(null); setLoading(true);
    try { setPreview(await api<ProductMetadataPreview>('/product-metadata','POST',{url:value.url})); }
    catch(e) { setError(message(e)); }
    finally { setLoading(false); }
  }
  const current=preview?.url===value.url ? preview : null;
  return <div className="metadata-lookup">
    <button type="button" className="button outline small" disabled={loading || !value.url} onClick={()=>void retrieve()}>
      {loading?'Checking store…':'Retrieve details from link'}
    </button>
    <p className="fine">Optional. Public page details may be incomplete. Price is a snapshot; review all fields before saving.</p>
    <ErrorText text={error}/>
    {current&&<div className="metadata-preview" role="status">
      <strong>{current.status==='success'?'Details found':current.status==='partial'?'Some details found':'Details unavailable'}</strong>
      <p>{current.message}</p>
      {(current.name || current.store || current.price!==null || current.imageUrl)&&<>
        <dl><dt>Name</dt><dd>{current.name || 'Missing'}</dd><dt>Store</dt><dd>{current.store || 'Missing'}</dd>
          <dt>Price</dt><dd>{current.price===null?'Missing':usd(current.price)}</dd>
          <dt>Image URL</dt><dd>{current.imageUrl || 'Missing'}</dd></dl>
        <p className="fine">Missing: {current.missingFields.length?current.missingFields.join(', '):'none'}</p>
        <button type="button" className="button outline small" onClick={()=>change({...value,
          name:current.name??value.name, store:current.store??value.store,
          price:current.price??value.price, imageUrl:current.imageUrl??value.imageUrl,
          url:current.url})}>Use these details in editable fields</button>
      </>}
    </div>}
  </div>;
}
export function ProductFieldsEditor({ value, change }: { value: ProductFields; change: (value: ProductFields) => void }) {
  return <><div className="field-pair">
      <label>Product name<input required maxLength={120} value={value.name} onChange={e=>change({...value,name:e.target.value})}/></label>
      <label>Storefront<input maxLength={120} value={value.store??''} onChange={e=>change({...value,store:e.target.value||null})}/></label>
    </div>
    <label>Store link<input type="url" maxLength={2048} placeholder="https://store.example/product" value={value.url??''} onChange={e=>change({...value,url:e.target.value||null})}/></label>
    <ProductMetadataLookup value={value} change={change}/>
    <label>Image URL<input type="url" maxLength={2048} value={value.imageUrl??''} onChange={e=>change({...value,imageUrl:e.target.value||null})}/></label>
    <div className="field-pair">
      <label>Price (USD)<input type="number" min="0" step="0.01" max="9999999999.99" value={value.price??''} onChange={e=>change({...value,price:e.target.value===''?null:e.target.valueAsNumber})}/></label>
      <label>Availability<select value={value.availability??''} onChange={e=>change({...value,availability:e.target.value||null})}>
        <option value="">Unknown</option><option>In stock</option><option>Out of stock</option></select></label>
    </div>
    <label>Note<textarea maxLength={1000} rows={2} value={value.note??''} onChange={e=>change({...value,note:e.target.value||null})}/></label></>;
}
export function Products({ id, revision, editHref }: { id: string; revision: number; editHref?: string }) {
  const path = byId(id) + '/products';
  const data = useData<Product[]>(path, revision);
  return <section className="products"><div className="products-heading"><h2>Products in this loadout</h2>
    {editHref&&<a className="button outline small" href={editHref}>Edit products</a>}</div>
    <ErrorText text={data.error}/>
    {data.loading ? <p role="status">Loading products…</p> : data.data && <div className="product-list">
      {!data.data.length && <p className="product-empty">No products have been added.</p>}
      {data.data.map(p=><article key={p.id} className="product-card">
        <div className="product-icon"><Layers size={20}/></div>
        <div className="product-copy"><h3>{p.name}</h3>
        <p>{p.store || 'Store not specified'} · {p.price===null?'Price unavailable':usd(p.price)} · {p.availability || 'Availability unknown'}</p>
        {p.note&&<p>{p.note}</p>}{p.url?<a href={p.url} target="_blank" rel="noopener noreferrer">Visit product link <ExternalLink size={14}/></a>:<p>No store link provided.</p>}</div>
      </article>)}</div>}
  </section>;
}
function CommentsList({ entries, signedIn, submit, busy }: {
  entries: Feedback[]; signedIn: boolean; submit: (body:string)=>Promise<boolean>; busy: boolean;
}) {
  const [body,setBody] = useState('');
  return <div><h3>Comments</h3>
    {entries.length===0&&<p>No comments yet.</p>}
    {entries.map(x=><article className="feedback" key={x.id}><strong>@{x.username}</strong><p>{x.body}</p></article>)}
    {signedIn&&<form onSubmit={async e=>{e.preventDefault();if(await submit(body))setBody('');}}>
      <label>Write a comment<textarea required maxLength={3000} rows={2} value={body} onChange={e=>setBody(e.target.value)}/></label>
      <button className="button dark small" disabled={busy||!body.trim()}>Post comment</button>
    </form>}
  </div>;
}
export function CommunityPanel({ id, signedIn, canReact, signIn, authRevision }: {
  id:string; signedIn:boolean; canReact:boolean; signIn:()=>void; authRevision:string;
}) {
  const [revision,setRevision]=useState(0);
  const [value,setValue]=useState<Community|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const path=byId(id);
  useEffect(()=>{
    const c=new AbortController();
    api<Community>(path+'/community','GET',undefined,c.signal).then(setValue).catch(e=>{if(!c.signal.aborted)setError(message(e));});
    return ()=>c.abort();
  },[path,authRevision,revision]);
  async function send(action:string,method:string,body?:object) {
    if(!signedIn){signIn();return false;}
    setBusy(true);setError('');
    try {
      await api(path+'/'+action,method,body);
      const updated=await api<Community>(path+'/community');
      setValue(updated);
      return true;
    } catch(e) {
      if(e instanceof ApiError && e.status===401){setError('Your session ended. Sign in again to continue.');signIn();}
      else setError(message(e));
      return false;
    } finally {setBusy(false);}
  }
  return <section className="products community"><h2>Community</h2>
    {value?<>{canReact&&<div className="action-row"><button className="button outline small reaction-button" aria-label={`${signedIn&&value.liked?'Unlike':'Like'} loadout, ${value.likes} likes`} aria-pressed={signedIn&&value.liked} disabled={busy} onClick={()=>void send('like',signedIn&&value.liked?'DELETE':'PUT')}><Heart size={18} fill={signedIn&&value.liked?'currentColor':'none'} aria-hidden="true"/><span aria-hidden="true">{value.likes}</span></button>
      <button className="button outline small reaction-button" aria-label={`${signedIn&&value.bookmarked?'Remove bookmark from':'Bookmark'} loadout, ${value.bookmarks} bookmarks`} aria-pressed={signedIn&&value.bookmarked} disabled={busy} onClick={()=>void send('bookmark',signedIn&&value.bookmarked?'DELETE':'PUT')}><Bookmark size={18} fill={signedIn&&value.bookmarked?'currentColor':'none'} aria-hidden="true"/><span aria-hidden="true">{value.bookmarks}</span></button></div>}
      {!signedIn&&<p>Sign in to comment.</p>}
      <CommentsList entries={value.comments} signedIn={signedIn} busy={busy} submit={body=>send('comments','POST',{body})}/>
    </>:!error?<p role="status">Loading community activity…</p>:<button className="button outline small" onClick={()=>{setError('');setRevision(x=>x+1);}}>Retry</button>}
    <ErrorText text={error}/>
  </section>;
}
