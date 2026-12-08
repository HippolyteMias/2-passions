import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ImagePlus, Upload, ShieldCheck, Pencil, Trash2, ExternalLink, X, Search, Save, Eye } from 'lucide-react'
import { supabase } from '../lib/supabase'

type EntityOption = { id: string; title: string }
type MediaRow = { id: string; entity_id: string | null; storage_path: string; public_derivative_path: string | null; file_name: string | null; caption: string | null; credit: string | null; rights_status: string; consent_reviewed: boolean; anonymization_reviewed: boolean; editorial_status: string; created_at: string; mime_type?: string | null; file_size?: number | null }
type MediaView = MediaRow & { previewUrl: string | null }
type Rect = { x:number; y:number; w:number; h:number }

export default function MediaLibrary({ profileId, entities, canEdit, canDelete, onMessage }: { profileId:string; entities:EntityOption[]; canEdit:boolean; canDelete:boolean; onMessage:(value:string)=>void }) {
 const canvasRef=useRef<HTMLCanvasElement|null>(null), imageRef=useRef<HTMLImageElement|null>(null)
 const [file,setFile]=useState<File|null>(null),[caption,setCaption]=useState(''),[credit,setCredit]=useState(''),[entityId,setEntityId]=useState('')
 const [rights,setRights]=useState(false),[consent,setConsent]=useState(false),[anonymized,setAnonymized]=useState(false)
 const [rects,setRects]=useState<Rect[]>([]),[preview,setPreview]=useState<Rect|null>(null),[start,setStart]=useState<{x:number;y:number}|null>(null),[drawing,setDrawing]=useState(false)
 const [rows,setRows]=useState<MediaView[]>([]),[busy,setBusy]=useState(false),[search,setSearch]=useState('')
 const [editing,setEditing]=useState<MediaView|null>(null),[editCaption,setEditCaption]=useState(''),[editCredit,setEditCredit]=useState(''),[editEntity,setEditEntity]=useState(''),[editRights,setEditRights]=useState('cleared'),[editConsent,setEditConsent]=useState(false),[editAnonymized,setEditAnonymized]=useState(false)

 async function refresh(){
  if(!supabase)return
  const {data,error}=await supabase.from('media_assets').select('id,entity_id,storage_path,public_derivative_path,file_name,caption,credit,rights_status,consent_reviewed,anonymization_reviewed,editorial_status,created_at,mime_type,file_size').order('created_at',{ascending:false}).limit(200)
  if(error){onMessage('Médiathèque : '+error.message);return}
  const enriched=await Promise.all((data||[]).map(async (row:any)=>{
   const path=row.public_derivative_path||row.storage_path
   const bucket=row.public_derivative_path?'media-public':'media-originals'
   const {data:signed}=await supabase!.storage.from(bucket).createSignedUrl(path,600)
   return {...row,previewUrl:signed?.signedUrl||null} as MediaView
  }))
  setRows(enriched)
 }
 useEffect(()=>{void refresh()},[])
 useEffect(()=>{
  if(!file)return
  const url=URL.createObjectURL(file),img=new Image()
  img.onload=()=>{imageRef.current=img;const canvas=canvasRef.current;if(canvas){const scale=Math.min(1,1200/img.width);canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);const ctx=canvas.getContext('2d');ctx?.drawImage(img,0,0,canvas.width,canvas.height)}setRects([])}
  img.src=url
  return()=>URL.revokeObjectURL(url)
 },[file])
 useEffect(()=>{
  const canvas=canvasRef.current,img=imageRef.current;if(!canvas||!img)return
  const ctx=canvas.getContext('2d');if(!ctx)return
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
  ;[...rects,...(preview?[preview]:[])].forEach(r=>{ctx.fillStyle='rgba(198,32,38,.22)';ctx.fillRect(r.x,r.y,r.w,r.h);ctx.strokeStyle='#c62026';ctx.lineWidth=2;ctx.strokeRect(r.x,r.y,r.w,r.h)})
 },[rects,preview,file])
 const filtered=useMemo(()=>rows.filter(row=>(row.caption||'').toLowerCase().includes(search.toLowerCase())||(row.file_name||'').toLowerCase().includes(search.toLowerCase())||(entities.find(e=>e.id===row.entity_id)?.title||'').toLowerCase().includes(search.toLowerCase())),[rows,search,entities])
 const stats=useMemo(()=>({total:rows.length,published:rows.filter(x=>x.editorial_status==='published').length,drafts:rows.filter(x=>x.editorial_status!=='published').length}),[rows])
 function point(e:PointerEvent<HTMLCanvasElement>){const c=canvasRef.current!,b=c.getBoundingClientRect();return{x:(e.clientX-b.left)*c.width/b.width,y:(e.clientY-b.top)*c.height/b.height}}
 function down(e:PointerEvent<HTMLCanvasElement>){if(!file)return;e.currentTarget.setPointerCapture(e.pointerId);const p=point(e);setStart(p);setPreview({x:p.x,y:p.y,w:0,h:0});setDrawing(true)}
 function move(e:PointerEvent<HTMLCanvasElement>){if(!drawing||!start)return;const p=point(e);setPreview({x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)})}
 function up(){if(preview&&preview.w>8&&preview.h>8)setRects(old=>[...old,preview]);setPreview(null);setDrawing(false);setStart(null)}
 function exportDerivative():Promise<Blob>{return new Promise((resolve,reject)=>{
  const img=imageRef.current,canvas=canvasRef.current;if(!img||!canvas){reject(new Error('Aucune image chargée'));return}
  const source=document.createElement('canvas');source.width=canvas.width;source.height=canvas.height
  const sourceCtx=source.getContext('2d'),ctx=canvas.getContext('2d');if(!sourceCtx||!ctx){reject(new Error('Canvas indisponible'));return}
  sourceCtx.drawImage(img,0,0,source.width,source.height);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0)
  rects.forEach(r=>{const x=Math.max(0,Math.floor(r.x)),y=Math.max(0,Math.floor(r.y)),w=Math.min(canvas.width-x,Math.ceil(r.w)),h=Math.min(canvas.height-y,Math.ceil(r.h));if(w<2||h<2)return;const small=document.createElement('canvas');small.width=Math.max(1,Math.ceil(w/14));small.height=Math.max(1,Math.ceil(h/14));const sctx=small.getContext('2d');if(!sctx)return;sctx.drawImage(source,x,y,w,h,0,0,small.width,small.height);ctx.imageSmoothingEnabled=false;ctx.drawImage(small,0,0,small.width,small.height,x,y,w,h);ctx.imageSmoothingEnabled=true})
  canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Export JPEG impossible')),'image/jpeg',.9)
 })}
 function resetUpload(){setFile(null);setCaption('');setCredit('');setEntityId('');setRects([]);setRights(false);setConsent(false);setAnonymized(false)}
 async function saveNew(){
  if(!supabase||!canEdit||!file||!entityId||!rights||!consent||!anonymized){onMessage('Sélectionne un dossier et confirme les trois contrôles avant l’enregistrement.');return}
  setBusy(true)
  try{
   const derivative=await exportDerivative(),id=crypto.randomUUID(),safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),originalPath=id+'/original-'+safeName,derivativePath=id+'/public-derivative.jpg'
   const original=await supabase.storage.from('media-originals').upload(originalPath,file,{contentType:file.type,upsert:false});if(original.error)throw original.error
   const derived=await supabase.storage.from('media-public').upload(derivativePath,derivative,{contentType:'image/jpeg',upsert:false})
   if(derived.error){await supabase.storage.from('media-originals').remove([originalPath]);throw derived.error}
   const result=await supabase.from('media_assets').insert({id,entity_id:entityId,storage_path:originalPath,public_derivative_path:derivativePath,media_type:'image',mime_type:file.type,file_name:file.name,file_size:file.size,caption:caption||null,alt_text:caption||null,credit:credit||null,rights_status:'cleared',rights_notes:'Contrôle déclaré par le membre de l’équipe lors de l’import.',consent_reviewed:true,anonymization_reviewed:true,editorial_status:'draft',uploaded_by:profileId})
   if(result.error){await supabase.storage.from('media-originals').remove([originalPath]);await supabase.storage.from('media-public').remove([derivativePath]);throw result.error}
   onMessage('Média importé en brouillon.');resetUpload();await refresh()
  }catch(error){onMessage('Import média impossible : '+(error instanceof Error?error.message:'erreur inconnue'))}
  finally{setBusy(false)}
 }
 function openEdit(row:MediaView){
  setEditing(row);setEditCaption(row.caption||'');setEditCredit(row.credit||'');setEditEntity(row.entity_id||'');setEditRights(row.rights_status||'needs_review');setEditConsent(row.consent_reviewed);setEditAnonymized(row.anonymization_reviewed);setFile(null);setRects([])
 }
 async function saveEdit(){
  if(!supabase||!editing||!canEdit)return
  if(!editEntity){onMessage('Associe le média à un dossier.');return}
  if(file&&!canDelete){onMessage('Le remplacement du fichier est réservé aux administrateurs.');return}\n  if(file&&(!editRights||!editConsent||!editAnonymized)){onMessage('Confirme les droits, le consentement et l’anonymisation avant de remplacer le fichier.');return}
  setBusy(true)
  try{
   let nextOriginal=editing.storage_path,nextDerivative=editing.public_derivative_path
   if(file){
    const derivative=await exportDerivative(),version=crypto.randomUUID(),safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_')
    nextOriginal=editing.id+'/original-'+version+'-'+safeName
    nextDerivative=editing.id+'/public-derivative-'+version+'.jpg'
    const original=await supabase.storage.from('media-originals').upload(nextOriginal,file,{contentType:file.type,upsert:false})
    if(original.error)throw original.error
    const derived=await supabase.storage.from('media-public').upload(nextDerivative,derivative,{contentType:'image/jpeg',upsert:false})
    if(derived.error){await supabase.storage.from('media-originals').remove([nextOriginal]);throw derived.error}
   }
   const patch={entity_id:editEntity,caption:editCaption||null,alt_text:editCaption||null,credit:editCredit||null,rights_status:editRights,consent_reviewed:editConsent,anonymization_reviewed:editAnonymized,...(file?{storage_path:nextOriginal,public_derivative_path:nextDerivative,mime_type:file.type,file_name:file.name,file_size:file.size}:{})}
   const {error}=await supabase.from('media_assets').update(patch).eq('id',editing.id)
   if(error){if(file){await supabase.storage.from('media-originals').remove([nextOriginal]);if(nextDerivative)await supabase.storage.from('media-public').remove([nextDerivative])}throw error}
   if(file){
    const cleanup=await Promise.all([supabase.storage.from('media-originals').remove([editing.storage_path]),editing.public_derivative_path?supabase.storage.from('media-public').remove([editing.public_derivative_path]):Promise.resolve({error:null})])
    if(cleanup.some(x=>x.error))onMessage('Média modifié, mais un ancien fichier n’a pas pu être nettoyé.')
   }
   setEditing(null);setFile(null);setRects([]);onMessage('Média et informations enregistrés.');await refresh()
  }catch(error){onMessage('Modification impossible : '+(error instanceof Error?error.message:'erreur inconnue'))}
  finally{setBusy(false)}
 }
 async function removeMedia(row:MediaView){
  if(!supabase||!canEdit)return
  if(!window.confirm('Supprimer définitivement ce média et ses deux fichiers ? Cette action est irréversible.'))return
  setBusy(true)
  const {error}=await supabase.from('media_assets').delete().eq('id',row.id)
  if(error){setBusy(false);onMessage('Suppression impossible : '+error.message);return}
  const cleanup=await Promise.all([supabase.storage.from('media-originals').remove([row.storage_path]),row.public_derivative_path?supabase.storage.from('media-public').remove([row.public_derivative_path]):Promise.resolve({error:null})])
  setBusy(false)
  onMessage(cleanup.some(x=>x.error)?'Média retiré de la médiathèque, mais un fichier de stockage reste à nettoyer.':'Média et fichiers supprimés.')
  await refresh()
 }
 async function publish(row:MediaView){
  if(!supabase||!canEdit)return
  const {error}=await supabase.from('media_assets').update({editorial_status:'published'}).eq('id',row.id)
  onMessage(error?'Publication refusée : '+error.message:'Média publié après validation.');if(!error)await refresh()
 }
 async function openOriginal(row:MediaView){
  if(!supabase)return
  const {data,error}=await supabase.storage.from('media-originals').createSignedUrl(row.storage_path,300)
  if(error||!data?.signedUrl){onMessage('Original inaccessible : '+(error?.message||'erreur inconnue'));return}
  window.open(data.signedUrl,'_blank','noopener,noreferrer')
 }
 return <div className="media-library">
  <section className="media-stats"><div><span>MÉDIAS</span><b>{stats.total}</b></div><div><span>PUBLIÉS</span><b>{stats.published}</b></div><div><span>BROUILLONS</span><b>{stats.drafts}</b></div></section>
  <section className="admin-panel">
   <div className="panel-heading"><div><span className="admin-kicker">ARCHIVES VISUELLES</span><h2>Importer un média</h2></div><ImagePlus/></div>
   <p className="security-note">Les originaux restent privés. Seul le dérivé contrôlé peut être diffusé. Les zones dessinées sur l’image sont pixelisées dans le dérivé public.</p>
   <label>FICHIER IMAGE<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setEditing(null);setFile(e.target.files?.[0]||null)}}/></label>
   {file&&!editing&&<><div className="anonymizer-help"><ShieldCheck size={18}/> Trace les visages, plaques et détails identifiants à pixeliser.</div><canvas ref={canvasRef} className="anonymizer-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}/><div className="row-actions"><button type="button" onClick={()=>setRects([])}>Effacer les zones</button><span>{rects.length} zone(s) à pixeliser</span></div></>}
   <div className="form-grid"><label>DOSSIER ASSOCIÉ<select value={entityId} onChange={e=>setEntityId(e.target.value)}><option value="">Choisir un dossier…</option>{entities.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label><label>LÉGENDE / TEXTE ALTERNATIF<input value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Description du média"/></label></div>
   <label>CRÉDIT PHOTO / VIDÉO<input value={credit} onChange={e=>setCredit(e.target.value)} placeholder="Auteur, agence ou provenance"/></label>
   <div className="validation-checks"><label><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/> Droits d’utilisation vérifiés</label><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Droit à l’image vérifié ou non applicable</label><label><input type="checkbox" checked={anonymized} onChange={e=>setAnonymized(e.target.checked)}/> Anonymisation contrôlée ou non nécessaire</label></div>
   {canEdit&&<button className="primary" type="button" disabled={busy||!file} onClick={()=>void saveNew()}><Upload size={15}/>{busy?'IMPORT…':'ENREGISTRER EN BROUILLON'}</button>}
  </section>
  <section className="admin-panel">
   <div className="panel-heading"><div><span className="admin-kicker">MÉDIATHÈQUE</span><h2>Bibliothèque des médias</h2></div><span className="status-pill">{rows.length} fichier(s)</span></div>
   <div className="media-toolbar"><div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher une légende, un fichier ou un dossier…"/></div><button className="icon-button" onClick={()=>void refresh()} title="Actualiser"><Eye size={16}/></button></div>
   <div className="media-grid">{filtered.map(row=><article className="media-card" key={row.id}>
    <div className="media-thumb">{row.previewUrl?<img src={row.previewUrl} alt={row.caption||row.file_name||'Aperçu du média'}/>:<div className="media-no-preview">Aperçu indisponible</div>}</div>
    <div className="media-card-body"><div className="media-card-heading"><b>{row.caption||row.file_name||'Média sans légende'}</b><span className={'status-pill '+row.editorial_status}>{row.editorial_status==='published'?'Publié':'Brouillon'}</span></div>
     <small>{entities.find(e=>e.id===row.entity_id)?.title||'Sans dossier'} · {row.file_name||'Fichier sans nom'}</small><small>Crédit : {row.credit||'Non renseigné'} · {new Date(row.created_at).toLocaleDateString('fr-FR')}</small>
     <div className="media-card-actions"><button type="button" onClick={()=>void openOriginal(row)}><ExternalLink size={14}/> Original</button>{canEdit&&<button type="button" onClick={()=>openEdit(row)}><Pencil size={14}/> Modifier</button>}{canEdit&&row.editorial_status!=='published'&&row.rights_status==='cleared'&&row.consent_reviewed&&row.anonymization_reviewed&&<button type="button" className="media-publish" onClick={()=>void publish(row)}>Publier</button>}{canDelete&&<button type="button" className="media-delete" onClick={()=>void removeMedia(row)}><Trash2 size={14}/> Supprimer</button>}</div>
    </div>
   </article>)}</div>
   {!filtered.length&&<p className="empty-state">Aucun média ne correspond à cette recherche.</p>}
  </section>
  {editing&&<div className="modal-backdrop"><section className="editor-modal media-edit-modal">
   <div className="panel-heading"><div><span className="admin-kicker">MODIFICATION DU MÉDIA</span><h2>Modifier le fichier et ses informations</h2></div><button className="icon-button" onClick={()=>{setEditing(null);setFile(null);setRects([])}}><X size={17}/></button></div>
   <div className="media-edit-preview">{editing.previewUrl&&<img src={editing.previewUrl} alt={editing.caption||'Média actuel'}/>}</div>
   {canDelete&&<label>REMPLACER LE FICHIER (ADMINISTRATEUR)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>}{!canDelete&&<p className="document-note">Le remplacement du fichier et sa suppression sont réservés aux administrateurs. Tu peux modifier les informations éditoriales ici.</p>}
   {file&&<><div className="anonymizer-help"><ShieldCheck size={18}/> Redessine les zones à pixeliser sur le nouveau fichier avant son remplacement.</div><canvas ref={canvasRef} className="anonymizer-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}/><div className="row-actions"><button type="button" onClick={()=>setRects([])}>Effacer les zones</button><span>{rects.length} zone(s) à pixeliser</span></div></>}
   <label>DOSSIER ASSOCIÉ<select value={editEntity} onChange={e=>setEditEntity(e.target.value)}><option value="">Choisir un dossier…</option>{entities.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
   <label>LÉGENDE / TEXTE ALTERNATIF<input value={editCaption} onChange={e=>setEditCaption(e.target.value)}/></label><label>CRÉDIT PHOTO / VIDÉO<input value={editCredit} onChange={e=>setEditCredit(e.target.value)}/></label>
   <div className="form-grid"><label>ÉTAT DES DROITS<select value={editRights} onChange={e=>setEditRights(e.target.value)}><option value="cleared">Droits vérifiés</option><option value="needs_review">À vérifier</option><option value="unknown">Inconnus</option></select></label><label>CONSENTEMENT / DROIT À L’IMAGE<select value={editConsent?'yes':'no'} onChange={e=>setEditConsent(e.target.value==='yes')}><option value="no">Non confirmé</option><option value="yes">Vérifié / non applicable</option></select></label><label>ANONYMISATION<select value={editAnonymized?'yes':'no'} onChange={e=>setEditAnonymized(e.target.value==='yes')}><option value="no">À vérifier</option><option value="yes">Contrôlée / non nécessaire</option></select></label></div>
   <div className="modal-actions"><button type="button" onClick={()=>{setEditing(null);setFile(null);setRects([])}}>ANNULER</button><button className="primary" disabled={busy} onClick={()=>void saveEdit()}><Save size={14}/>{busy?'ENREGISTREMENT…':'ENREGISTRER'}</button></div>
  </section></div>}
 </div>
}
