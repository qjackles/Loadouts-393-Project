import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Layers, LogOut, Plus, Search, X } from 'lucide-react';
import { api, ApiError, byId, categories, message, usd, type Loadout, type Product, type ProductFields, type Profile, type User } from './api';
import { Cards, CommunityPanel, emptyProduct, ErrorText, Price, ProductFieldsEditor, Products, useData } from './parts';
import './style.css';

type View = {page:string; id:string};
const currentView = ():View => {
  const [page='',id='']=location.hash.slice(1).split('/');
  return {page,id};
};
const profilePath = (id:string) => '/profiles/'+encodeURIComponent(id);
const optionCategories = categories.map(c=><option key={c}>{c}</option>);

function AuthDialog({ initial, close, done }: {
  initial:'login'|'register'; close:()=>void; done:(user:User)=>void;
}) {
  const [mode,setMode]=useState(initial);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [dialog,setDialog]=useState<HTMLDialogElement|null>(null);
  useEffect(()=>{ if(dialog && !dialog.open) dialog.showModal(); },[dialog]);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault(); const f=new FormData(e.currentTarget);setError('');setBusy(true);
    try {done(await api<User>('/auth/'+mode,'POST',Object.fromEntries(f)));}
    catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <dialog ref={setDialog} className="modal auth-dialog" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <button type="button" aria-label="Close" className="modal-close icon-button" onClick={close} disabled={busy}><X size={20}/></button>
    <h2>{mode==='login'?'Sign in':'Create an account'}</h2>
    <form key={mode} onSubmit={submit}>
      {mode==='register'&&<label>Username<input name="username" autoComplete="username" required maxLength={255}/></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required maxLength={255}/></label>
      <label>Password<input name="password" type="password" autoComplete={mode==='register'?'new-password':'current-password'} required minLength={mode==='register'?8:undefined} maxLength={72}/></label>
      <ErrorText text={error}/><button className="button dark full" disabled={busy}>{busy?'Working…':mode==='login'?'Sign in':'Create account'}</button>
    </form>
    <p><button type="button" className="text-button" disabled={busy} onClick={()=>{setError('');setMode(mode==='login'?'register':'login');}}>{mode==='login'?'Create an account':'Back to sign in'}</button></p>
  </dialog>;
}
function Discover({ revision, create }: { revision:number; create:()=>void }) {
  const [query,setQuery]=useState('');
  const [search,setSearch]=useState('');
  const [category,setCategory]=useState('');
  const [sort,setSort]=useState('newest');
  const [range,setRange]=useState({min:'',max:''});
  const [min,setMin]=useState('');
  const [max,setMax]=useState('');
  const [retry,setRetry]=useState(0);
  const [filterError,setFilterError]=useState('');
  const params=new URLSearchParams({q:search,category,sort});
  if(range.min) params.set('minPrice',range.min);
  if(range.max) params.set('maxPrice',range.max);
  const results=useData<Loadout[]>('/loadouts?'+params,revision+retry);
  function apply(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(min&&max&&Number(min)>Number(max)){setFilterError('Minimum price must be less than or equal to maximum price.');return;}
    setFilterError('');setSearch(query);setRange({min,max});
  }
  function reset(){setQuery('');setSearch('');setCategory('');setSort('newest');setMin('');setMax('');setRange({min:'',max:''});setFilterError('');}
  return <>
    <section className="hero"><div className="hero-copy"><div className="eyebrow"><span/> BUILT AROUND WHAT YOU LOVE</div>
      <h1>Discover your next thing<span>.</span></h1><p>Find ideas for your next hobby and share the gear you use.</p>
      <button className="button dark" onClick={create}><Plus size={18}/> Create a loadout</button>
    </div><div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><Layers size={112} strokeWidth={.75}/></div></section>
    <section className="collections"><h2>Discover loadouts</h2>
      <form className="discover-form" role="search" onSubmit={apply}>
        <div className="discover-row"><label><span><Search size={14}/> Search</span><input value={query} maxLength={200} onChange={e=>setQuery(e.target.value)} placeholder="Try baking or camping"/></label>
        <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="price-low">Price low to high</option><option value="price-high">Price high to low</option></select></label></div>
        <div className="discover-row"><label>Minimum known price<input type="number" min="0" step=".01" value={min} onChange={e=>setMin(e.target.value)}/></label>
        <label>Maximum known price<input type="number" min="0" step=".01" value={max} onChange={e=>setMax(e.target.value)}/></label>
        <div className="action-row"><button className="button dark small">Search and apply</button><button type="button" className="button outline small" onClick={reset}>Clear filters</button></div></div>
      </form>
      <div className="categories">{['',...categories].map(c=><button key={c} type="button" aria-pressed={c===category} className={c===category?'selected':''} onClick={()=>setCategory(c)}>{c||'All collections'}</button>)}</div>
      <ErrorText text={filterError}/><ErrorText text={results.error}/>
      {results.loading?<p role="status">Loading collections…</p>:results.error?<button className="button outline" onClick={()=>setRetry(x=>x+1)}>Try again</button>
        :results.data&&<Cards items={results.data} empty="No collections match your search."/>}
    </section>
  </>;
}
function Listing({ page, revision }: {page:'mine'|'bookmarks'; revision:number}) {
  const {data,error,loading}=useData<Loadout[]>('/loadouts/'+page,revision);
  return <section className="page"><h1>{page==='mine'?'My loadouts':'Bookmarks'}</h1><ErrorText text={error}/>
    {loading?<p role="status">Loading…</p>:data&&<Cards items={data} empty={page==='mine'?'You have no saved loadouts.':'You have no bookmarks yet.'}/>}</section>;
}
type PendingProduct = {key:number; fields:ProductFields};
type LoadoutInfo = {title:string; category:string; description:string};

function productIssue(fields:ProductFields):string|null {
  if(!fields.name.trim()) return 'Add a product name.';
  if(fields.name.trim().length>120) return 'Product name must be 120 characters or fewer.';
  for(const [label,value] of [['Store link',fields.url],['Image URL',fields.imageUrl]] as const) {
    if(value) {
      try {
        const url=new URL(value);
        if(!['http:','https:'].includes(url.protocol) || !url.hostname || url.username || url.password || value.length>2048)
          return `${label} must be a valid http or https URL.`;
      } catch { return `${label} must be a valid http or https URL.`; }
    }
  }
  if(fields.store && fields.store.trim().length>120) return 'Storefront must be 120 characters or fewer.';
  if(fields.note && fields.note.trim().length>1000) return 'Note must be 1000 characters or fewer.';
  if(fields.price!==null && (!Number.isFinite(fields.price) || fields.price<0 || fields.price>9999999999.99
      || Math.abs(fields.price*100-Math.round(fields.price*100))>0.000001))
    return 'Enter a nonnegative USD price with at most two decimal places.';
  return null;
}

function CreateFlow({ step, changed }: {step:string; changed:()=>void}) {
  const [info,setInfo]=useState<LoadoutInfo>({title:'',category:'',description:''});
  const [approved,setApproved]=useState(false);
  const [products,setProducts]=useState<PendingProduct[]>([]);
  const counter=React.useRef(0);
  const [selected,setSelected]=useState<number|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const productPage=step==='products' && approved;
  const selectedProduct=products.find(p=>p.key===selected);
  function approve(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!info.title.trim()) {setError('Enter a loadout name.');return;}
    setApproved(true);setError('');location.hash='create/products';
  }
  function addProduct(){
    if(products.length>=50)return;
    const key=counter.current++;
    setProducts(old=>[...old,{key,fields:{...emptyProduct}}]);setSelected(key);setError('');
  }
  function removeProduct(key:number){
    const remaining=products.filter(p=>p.key!==key);
    setProducts(remaining);
    if(selected===key)setSelected(remaining[0]?.key??null);
    setError('');
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    const draft=submitter?.value === 'draft';
    if(!info.title.trim()){setError('Enter a loadout name.');location.hash='create';return;}
    if(!draft && products.length===0){setError('Add at least one product before publishing.');return;}
    for(let i=0;i<products.length;i++){
      const issue=productIssue(products[i].fields);
      if(issue){setSelected(products[i].key);setError(`Product ${i+1}: ${issue}`);return;}
    }
    setError('');setBusy(true);
    try{
      const result=await api<Loadout>('/loadouts','POST',{...info,title:info.title.trim(),draft,products:products.map(p=>p.fields)});
      changed();location.hash='loadout/'+result.id;
    }catch(e){setError(message(e));}finally{setBusy(false);}
  }
  if(!productPage)return <section className="page editor"><a href="#mine" className="back"><ArrowLeft size={16}/> Back</a>
    <div className="eyebrow">STEP 1 OF 2 · LOADOUT DETAILS</div><h1>Create a loadout</h1>
    <form onSubmit={approve} className="editor-form">
      <label>Collection title<input required maxLength={120} value={info.title} onChange={e=>setInfo({...info,title:e.target.value})}/></label>
      <label>Category<select value={info.category} onChange={e=>setInfo({...info,category:e.target.value})}><option value="">Choose a category (optional)</option>{optionCategories}</select></label>
      <label>Description<textarea maxLength={5000} rows={4} value={info.description} onChange={e=>setInfo({...info,description:e.target.value})}/></label>
      <ErrorText text={error}/><div className="form-footer"><button className="button dark" type="submit">Continue to products</button></div>
    </form>
  </section>;
  return <section className="page create-products"><a href="#create" className="back"><ArrowLeft size={16}/> Back to loadout details</a>
    <div className="eyebrow">STEP 2 OF 2 · PRODUCTS</div><h1>Add products</h1>
    <p className="intro">{info.title} {info.category&&`· ${info.category}`}</p>
    <div className="create-products-layout"><aside className="create-products-sidebar" aria-label="Products in this loadout">
      <div className="create-products-sidebar-heading"><h2>Products <span>{products.length}</span></h2>
        <button type="button" className="button outline small" disabled={busy||products.length>=50} onClick={addProduct}><Plus size={16}/> Add product</button></div>
      {products.length===0&&<p className="product-empty">Add a product to start building this loadout.</p>}
      <div className="create-products-list">{products.map((p,i)=><button type="button" key={p.key}
        className={'create-product-preview'+(selected===p.key?' selected':'')} aria-pressed={selected===p.key}
        onClick={()=>{setSelected(p.key);setError('');}}>
        <span className="create-product-preview-icon"><Layers size={19}/></span>
        <span className="create-product-preview-copy"><strong>{p.fields.name.trim()||`Product ${i+1}`}</strong>
          <small>{p.fields.store?.trim()||'Store not specified'} · {p.fields.price===null?'Price unavailable':Number.isFinite(p.fields.price)?usd(p.fields.price):'Check price'}</small>
          <small>{productIssue(p.fields)?'Needs details':'Ready to publish'}</small></span>
      </button>)}</div>
    </aside><form className="create-product-editor" onSubmit={submit} noValidate>
      {selectedProduct?<><div className="create-product-editor-heading"><div><h2>Edit product {products.indexOf(selectedProduct)+1}</h2>
        <p>Changes are kept when you select another product.</p></div>
        <button type="button" className="button outline small" disabled={busy} onClick={()=>removeProduct(selectedProduct.key)}>Remove</button></div>
        <ProductFieldsEditor key={selectedProduct.key} value={selectedProduct.fields}
          change={fields=>setProducts(old=>old.map(p=>p.key===selectedProduct.key?{...p,fields}:p))}/>
      </>:<div className="create-product-editor-empty"><Layers size={32}/><h2>Select a product</h2>
        <p>Choose a preview in the sidebar to edit it, or add a new product.</p></div>}
      <ErrorText text={error}/><p className="fine">Product name is required. Links, prices, availability, and images are optional. Nothing is saved until you choose an action below.</p>
      <div className="form-footer"><button type="submit" value="draft" className="button outline" disabled={busy}>Save draft</button>
        <button type="submit" value="publish" className="button dark" disabled={busy}>Publish loadout</button></div>
    </form></div>
  </section>;
}

function Editor({ existing, changed }: { existing:Loadout; changed:()=>void }) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault(); const fields=new FormData(e.currentTarget);
    const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    const draft=submitter?.value==='draft';
    setError('');setBusy(true);
    try{
      const result=await api<Loadout>(byId(existing.id),'PUT',{...Object.fromEntries(fields),draft});
      changed();location.hash='loadout/'+result.id;
    }catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <section className="page editor"><a href={'#loadout/'+existing.id} className="back"><ArrowLeft size={16}/> Back</a>
    <h1>Edit loadout</h1><form onSubmit={submit} className="editor-form">
      <label>Collection title<input name="title" required maxLength={120} defaultValue={existing.title}/></label>
      <label>Category<select name="category" defaultValue={existing.category||''}><option value="">Choose a category (optional)</option>
        {existing.category&&!categories.includes(existing.category)&&<option>{existing.category}</option>}{optionCategories}</select></label>
      <label>Description<textarea name="description" maxLength={5000} rows={4} defaultValue={existing.description||''}/></label>
      <p className="fine">Drafts are visible only to you. A private profile also hides your published loadouts from other users.</p>
      <ErrorText text={error}/><div className="form-footer">
        <button disabled={busy} className="button outline" type="submit" value="draft">Save draft</button>
        <button disabled={busy} className="button dark" type="submit" value="publish">{!existing.draft?'Save and keep published':'Publish loadout'}</button>
      </div>
    </form></section>;
}
function EditPage({ id,user,changed }: {id:string;user:User;changed:()=>void}){
  const {data,loading,error}=useData<Loadout>(byId(id));
  if(loading)return <p className="page" role="status">Loading loadout…</p>;
  if(!data||data.ownerId!==user.id)return <section className="page"><ErrorText text={error||'Only the creator can edit this loadout.'}/></section>;
  return <Editor key={id} existing={data} changed={changed}/>;
}
type EditableProduct = PendingProduct & {id:string|null; dirty:boolean};
function EditProductsPage({ id,user,changed }: {id:string;user:User;changed:()=>void}) {
  const loadout=useData<Loadout>(byId(id));
  const owner=loadout.data?.ownerId===user.id;
  const source=useData<Product[]>(owner?byId(id)+'/products':null);
  const [items,setItems]=useState<EditableProduct[]>([]);
  const [removed,setRemoved]=useState<string[]>([]);
  const [selected,setSelected]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const counter=React.useRef(0);
  useEffect(()=>{
    if(source.data){
      const initial=source.data.map(p=>({key:counter.current++,id:p.id,fields:p as ProductFields,dirty:false}));
      setItems(initial);setSelected(initial[0]?.key??null);
    }
  },[source.data]);
  const current=items.find(p=>p.key===selected);
  const pending=items.some(p=>p.dirty)||removed.length>0;
  function addProduct(){
    if(items.length>=50)return;
    const key=counter.current++;
    setItems(old=>[...old,{key,id:null,fields:{...emptyProduct},dirty:true}]);setSelected(key);setError('');
  }
  function removeProduct(item:EditableProduct){
    if(item.id)setRemoved(old=>[...old,item.id!]);
    const remaining=items.filter(p=>p.key!==item.key);
    setItems(remaining);setSelected(remaining[0]?.key??null);setError('');
  }
  async function saveAll(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    for(let i=0;i<items.length;i++){
      const issue=productIssue(items[i].fields);
      if(issue){setSelected(items[i].key);setError(`Product ${i+1}: ${issue}`);return;}
    }
    setBusy(true);setError('');
    const path=byId(id)+'/products';
    try{
      for(const item of items.filter(p=>p.dirty)){
        try {
          const saved=await api<Product>(path+(item.id?'/'+item.id:''),item.id?'PUT':'POST',item.fields);
          setItems(old=>old.map(p=>p.key===item.key?{...p,id:saved.id,fields:saved,dirty:false}:p));
        } catch(e){setSelected(item.key);throw e;}
      }
      for(const productId of removed){
        await api(path+'/'+productId,'DELETE');
        setRemoved(old=>old.filter(x=>x!==productId));
      }
      changed();location.hash='loadout/'+id;
    }catch(e){setError(message(e)+' Some earlier changes may have saved; review and try again.');}
    finally{setBusy(false);}
  }
  if(loadout.loading||(owner&&(source.loading||!source.data&&!source.error)))return <p className="page" role="status">Loading products…</p>;
  if(!loadout.data||!owner)return <section className="page"><ErrorText text={loadout.error||'Only the creator can edit these products.'}/></section>;
  if(source.error)return <section className="page"><a className="back" href={'#loadout/'+id}><ArrowLeft size={16}/> Back to loadout</a>
    <ErrorText text={source.error}/></section>;
  return <section className="page create-products"><a href={'#loadout/'+id} className="back"
    onClick={e=>{if(pending&&!confirm('Leave without saving product changes?'))e.preventDefault();}}><ArrowLeft size={16}/> Back to loadout</a>
    <div className="eyebrow">EDIT PRODUCTS</div><h1>{loadout.data.title}</h1>
    <p className="intro">Select a product to edit it. Changes stay here until you save.</p>
    <div className="create-products-layout"><aside className="create-products-sidebar" aria-label="Products in this loadout">
      <div className="create-products-sidebar-heading"><h2>Products <span>{items.length}</span></h2>
        <button type="button" className="button outline small" disabled={busy||items.length>=50} onClick={addProduct}><Plus size={16}/> Add product</button></div>
      {items.length===0&&<p className="product-empty">No products yet. Add one to this loadout.</p>}
      <div className="create-products-list">{items.map((p,i)=><button type="button" key={p.key} disabled={busy}
        className={'create-product-preview'+(selected===p.key?' selected':'')} aria-pressed={selected===p.key}
        onClick={()=>{setSelected(p.key);setError('');}}>
        <span className="create-product-preview-icon"><Layers size={19}/></span>
        <span className="create-product-preview-copy"><strong>{p.fields.name.trim()||`Product ${i+1}`}</strong>
          <small>{p.fields.store?.trim()||'Store not specified'} · {p.fields.price===null?'Price unavailable':Number.isFinite(p.fields.price)?usd(p.fields.price):'Check price'}</small>
          <small>{productIssue(p.fields)?'Needs details':p.dirty?'Unsaved changes':'Saved'}</small></span>
      </button>)}</div>
    </aside><form className="create-product-editor" onSubmit={saveAll} noValidate>
      {current?<><div className="create-product-editor-heading"><div><h2>Edit product {items.indexOf(current)+1}</h2>
        <p>Switching products keeps your edits here until you save.</p></div>
        <button type="button" className="button outline small" disabled={busy} onClick={()=>removeProduct(current)}>Remove</button></div>
        <fieldset className="create-product-inputs" disabled={busy}><ProductFieldsEditor key={current.key} value={current.fields}
          change={fields=>setItems(old=>old.map(p=>p.key===current.key?{...p,fields,dirty:true}:p))}/></fieldset>
      </>:<div className="create-product-editor-empty"><Layers size={32}/><h2>Select a product</h2>
        <p>Choose a preview in the sidebar to edit it, or add a new product.</p></div>}
      <ErrorText text={error}/><p className="fine">Save changes applies all product edits and removals through the normal product endpoints.</p>
      <div className="form-footer"><button type="submit" className="button dark" disabled={busy}>{busy?'Saving…':'Save changes'}</button></div>
    </form></div>
  </section>;
}
function SimilarLoadouts({id,revision}:{id:string;revision:number}){
  const suggestions=useData<Loadout[]>(byId(id)+'/suggestions',revision);
  if(!suggestions.data?.length)return null;
  return <section className="products similar-loadouts"><h2>Similar Loadouts</h2><Cards items={suggestions.data} empty=""/></section>;
}
function Details({ id,user,revision,changed,signIn }: {id:string;user:User|null;revision:number;changed:()=>void;signIn:()=>void}) {
  const {data,loading,error}=useData<Loadout>(byId(id),revision);
  const [removeError,setRemoveError]=useState('');
  const [visibilityNote,setVisibilityNote]=useState('');
  const [busy,setBusy]=useState(false);
  async function changeVisibility(visibility:'private'|'public'){
    setBusy(true);setRemoveError('');setVisibilityNote('');
    try{
      const updated=await api<Loadout>(byId(id)+'/visibility','PATCH',{visibility});
      if(visibility==='public'&&!updated.publiclyVisible)
        setVisibilityNote('This loadout is published, but your private profile still hides it from other people. Make your profile public to share it.');
      changed();
    }catch(e){setRemoveError(message(e));}finally{setBusy(false);}
  }
  async function remove(){
    if(!confirm('Delete this loadout and its products?'))return;
    setRemoveError('');setBusy(true);
    try{await api(byId(id),'DELETE');changed();location.hash='mine';}
    catch(e){setRemoveError(message(e));}finally{setBusy(false);}
  }
  const owner=!!user && data?.ownerId===user.id;
  return <section className="page detail"><a className="back" href="#"><ArrowLeft size={16}/> Back to Discover</a>
    {loading?<p role="status">Loading loadout…</p>:!data?<ErrorText text={error||'This loadout is unavailable.'}/>:<>
      <div className="eyebrow">{data.draft?'PRIVATE DRAFT':data.publiclyVisible?data.category||'COLLECTION':'PRIVATE LOADOUT'}</div>
      <h1>{data.title}</h1><div className="detail-author">Created by <a href={'#profile/'+data.ownerId}>@{data.ownerUsername}</a></div>
      <div className="detail-overview"><p className="description">{data.description||'No description provided.'}</p>
        <aside className="detail-total"><span className="tiny-tag">LOADOUT PRICE</span><Price loadout={data}/>
          <p className="fine">Stored USD prices. Tax and shipping are excluded.</p></aside></div>
      {owner&&<div className="action-row detail-actions"><a className="button outline small" href={'#edit/'+id}>Edit loadout</a>
        {data.draft&&<button type="button" className="button dark small" disabled={busy} onClick={()=>void changeVisibility('public')}>Publish Draft</button>}
        <label className="visibility-control">Visibility<select value={data.visibility} disabled={busy}
          onChange={e=>void changeVisibility(e.target.value as 'private'|'public')}>
          <option value="private">Private</option><option value="public">Public</option></select></label>
        <button type="button" className="button outline small" disabled={busy} onClick={()=>void remove()}>Delete loadout</button></div>}
      {owner&&data.visibility==='public'&&!data.publiclyVisible&&!data.draft&&<p className="fine">Your private profile hides this loadout from other people.</p>}
      {visibilityNote&&<p className="fine" role="status">{visibilityNote}</p>}
      <ErrorText text={removeError}/>
      <Products id={id} revision={revision} editHref={owner?'#products/'+id:undefined}/>
      {data.publiclyVisible&&<CommunityPanel id={id} signedIn={!!user} canReact={!owner} signIn={signIn} authRevision={user?.id||''}/>}
      <SimilarLoadouts id={id} revision={revision}/>
    </>}
  </section>;
}
function ProfilePage({id,user,revision,changed}:{id:string;user:User|null;revision:number;changed:()=>void}){
  const {data,loading,error}=useData<Profile>(profilePath(id),revision);
  return <section className="page"><a className="back" href="#"><ArrowLeft size={16}/> Back to Discover</a>
    {loading?<p role="status">Loading profile…</p>:!data?<ErrorText text={error||'This profile is unavailable.'}/>:<>
      <h1>{data.displayName||'@'+data.username}</h1>
      {data.displayName&&<p>@{data.username}</p>}
      <p className="description">{data.bio||'No bio yet.'}</p>
      {data.privateProfile&&<p>This profile is private.</p>}
      {user?.id===id&&<ProfileForm profile={data} changed={changed}/>}
      <section className="products"><h2>Published loadouts</h2><Cards items={data.loadouts} empty="No published loadouts yet."/></section>
    </>}
  </section>;
}
function ProfileForm({profile,changed}:{profile:Profile;changed:()=>void}){
  const [bio,setBio]=useState(profile.bio??'');
  const [displayName,setDisplayName]=useState(profile.displayName??'');
  const [privateProfile,setPrivate]=useState(profile.privateProfile);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function save(e:FormEvent){
    e.preventDefault();setError('');setBusy(true);
    try{await api('/profiles/me','PUT',{displayName,bio,privateProfile});changed();}
    catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <form className="product-form" onSubmit={save}><h2>Edit your profile</h2>
    <label>Display name<input maxLength={80} value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>
    <label>Bio<textarea rows={3} maxLength={1000} value={bio} onChange={e=>setBio(e.target.value)}/></label>
    <label className="check-label"><input type="checkbox" checked={privateProfile} onChange={e=>setPrivate(e.target.checked)}/> Private profile</label>
    <p>When private, only you can see your profile and loadouts.</p>
    <button className="button dark" disabled={busy}>Save profile</button><ErrorText text={error}/>
  </form>;
}
function App(){
  const [view,setView]=useState(currentView);
  const [user,setUser]=useState<User|null>(null);
  const [checking,setChecking]=useState(true);
  const [auth,setAuth]=useState<'login'|'register'|null>(null);
  const [afterAuth,setAfterAuth]=useState('');
  const [notice,setNotice]=useState('');
  const [revision,setRevision]=useState(0);
  const [loggingOut,setLoggingOut]=useState(false);
  const changed=()=>setRevision(n=>n+1);
  useEffect(()=>{
    const hash=()=>{setView(currentView());window.scrollTo(0,0);};
    const sessionExpired=()=>{setUser(null);setNotice('Your session ended. Sign in again to continue.');};
    const controller=new AbortController();
    window.addEventListener('hashchange',hash);
    window.addEventListener('loadouts:session-expired',sessionExpired);
    api<User>('/auth/me','GET',undefined,controller.signal).then(u=>{if(!controller.signal.aborted)setUser(u);}).catch(e=>{
      if(!controller.signal.aborted&&(!(e instanceof ApiError)||e.status!==401))setNotice(message(e));
    }).finally(()=>{if(!controller.signal.aborted)setChecking(false);});
    return ()=>{window.removeEventListener('hashchange',hash);window.removeEventListener('loadouts:session-expired',sessionExpired);controller.abort();};
  },[]);
  function request(next=''){
    setAfterAuth(next);setAuth('login');
  }
  const create=()=>user?location.hash='create':request('create');
  async function logout(){
    setLoggingOut(true);
    try{await api('/auth/logout','POST');setUser(null);changed();location.hash='';}
    catch(e){setNotice(message(e));}finally{setLoggingOut(false);}
  }
  const protectedView=['mine','bookmarks','create','edit','products'].includes(view.page);
  let content:React.ReactNode;
  if(checking&&protectedView)content=<p className="page" role="status">Checking your session…</p>;
  else if(protectedView&&!user) content=<section className="page"><h1>Sign in to continue</h1><button className="button dark" onClick={()=>request()}>Sign in</button></section>;
  else if(view.page==='create') content=<CreateFlow key="new" step={view.id} changed={changed}/>;
  else if(view.page==='edit'&&user) content=<EditPage key={view.id} id={view.id} user={user} changed={changed}/>;
  else if(view.page==='products'&&user) content=<EditProductsPage key={view.id} id={view.id} user={user} changed={changed}/>;
  else if(view.page==='mine'||view.page==='bookmarks') content=<Listing key={view.page} page={view.page} revision={revision}/>;
  else if(view.page==='loadout'&&view.id) content=<Details key={view.id} id={view.id} user={user} revision={revision} changed={changed} signIn={()=>request()}/>;
  else if(view.page==='profile'&&view.id) content=<ProfilePage key={view.id} id={view.id} user={user} revision={revision} changed={changed}/>;
  else content=<Discover revision={revision} create={create}/>;
  return <><header className="header"><a className="brand" href="#" aria-label="Loadouts home"><span className="brand-icon"><Layers size={21}/></span>loadouts<span className="brand-dot">.</span></a>
    <nav aria-label="Main navigation">
      {user?<><a href="#mine">My loadouts</a><a href="#bookmarks">Bookmarks</a><a href={'#profile/'+user.id} className="username" aria-label="My profile">@{user.username}</a>
        <button type="button" className="icon-button" disabled={loggingOut} aria-label="Sign out" onClick={()=>void logout()}><LogOut size={19}/></button></>
        :<button type="button" className="text-button" disabled={checking} onClick={()=>request()}>Sign in</button>}
      <button type="button" className="button dark small" disabled={checking} onClick={create}><Plus size={16}/> Create loadout</button></nav></header>
    {notice&&<div className="notice" role="status">{notice}<button className="icon-button" onClick={()=>setNotice('')} aria-label="Dismiss"><X size={16}/></button></div>}
    <main>{content}</main><footer><a className="brand" href="#">loadouts.</a></footer>
    {auth&&<AuthDialog initial={auth} close={()=>setAuth(null)} done={u=>{setUser(u);setAuth(null);if(afterAuth)location.hash=afterAuth;changed();}}/>}
  </>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);

