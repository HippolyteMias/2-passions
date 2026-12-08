import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, MapPin, Pencil, RefreshCw, Search, Save, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Entity = {
  id: string; title: string; entity_type: string; summary: string | null
  event_date: string | null; event_status: string; editorial_status: string; territory: string | null
  city: string | null; department: string | null; region: string | null
  latitude: number | null; longitude: number | null
  public_location_label: string | null; location_precision: 'hidden' | 'approximate' | 'public'
}
type FormState = {
  event_date: string; event_status: string; territory: string; city: string; department: string
  region: string; latitude: string; longitude: string
  public_location_label: string; location_precision: 'hidden' | 'approximate' | 'public'
}
const blank: FormState = { event_date:'', event_status:'unknown', territory:'', city:'', department:'', region:'', latitude:'', longitude:'', public_location_label:'', location_precision:'hidden' }
const typeLabels: Record<string,string> = { mobilisation:'Mobilisation', event:'Événement', establishment:'Établissement', organisation:'Organisation', collective:'Collectif', document:'Document', resource:'Ressource' }
const statusLabels: Record<string,string> = { draft:'Brouillon', review:'À relire', published:'Publié', archived:'Archivé', rejected:'Refusé' }

export default function MapTimelineEditor({ profileId, onMessage }: { profileId:string; onMessage:(message:string)=>void }) {
  const [items,setItems] = useState<Entity[]>([])
  const [selected,setSelected] = useState<Entity|null>(null)
  const [form,setForm] = useState<FormState>(blank)
  const [search,setSearch] = useState('')
  const [busy,setBusy] = useState(false)
  const [loading,setLoading] = useState(true)
  const load = async () => {
    if (!supabase) return
    setLoading(true)
    const { data,error } = await supabase.from('entities')
      .select('id,title,entity_type,summary,event_date,event_status,editorial_status,territory,city,department,region,latitude,longitude,public_location_label,location_precision')
      .order('event_date',{ascending:false,nullsFirst:false}).limit(300)
    if (error) onMessage('Chargement carte/chronologie impossible : '+error.message)
    else setItems((data||[]) as Entity[])
    setLoading(false)
  }
  useEffect(()=>{ void load() },[])
  const filtered = useMemo(()=>items.filter(x=>(x.title+' '+(x.city||'')+' '+(x.department||'')+' '+(x.region||'')).toLowerCase().includes(search.toLowerCase())),[items,search])
  const open = (item:Entity) => {
    setSelected(item)
    setForm({
      event_date:item.event_date||'', event_status:item.event_status||'unknown', territory:item.territory||'',
      city:item.city||'', department:item.department||'', region:item.region||'',
      latitude:item.latitude==null?'':String(item.latitude), longitude:item.longitude==null?'':String(item.longitude),
      public_location_label:item.public_location_label||'', location_precision:item.location_precision||'hidden'
    })
  }
  const save = async (e:FormEvent) => {
    e.preventDefault()
    if (!supabase||!selected) return
    const lat=form.latitude.trim()===''?null:Number(form.latitude.trim().replace(',','.'))
    const lng=form.longitude.trim()===''?null:Number(form.longitude.trim().replace(',','.'))
    if ((lat===null)!==(lng===null)) { onMessage('Renseigne les deux coordonnées, ou laisse les deux vides.'); return }
    if (lat!==null&&(!Number.isFinite(lat)||lat < -90||lat>90)) { onMessage('Latitude invalide : valeur attendue entre -90 et 90.'); return }
    if (lng!==null&&(!Number.isFinite(lng)||lng < -180||lng>180)) { onMessage('Longitude invalide : valeur attendue entre -180 et 180.'); return }
    if (form.location_precision!=='hidden'&&lat===null) { onMessage('Ajoute des coordonnées pour afficher ce lieu sur la carte.'); return }
    setBusy(true)
    const {error}=await supabase.from('entities').update({
      event_date:form.event_date||null,event_status:form.event_status,territory:form.territory.trim()||null,
      city:form.city.trim()||null,department:form.department.trim()||null,region:form.region.trim()||null,
      latitude:lat,longitude:lng,public_location_label:form.public_location_label.trim()||null,
      location_precision:form.location_precision,updated_by:profileId,updated_at:new Date().toISOString()
    }).eq('id',selected.id)
    setBusy(false)
    if(error){onMessage('Enregistrement impossible : '+error.message);return}
    onMessage('Données de carte et de chronologie enregistrées.')
    setSelected(null)
    await load()
  }
  const mapped=items.filter(x=>x.editorial_status==='published'&&x.latitude!==null&&x.longitude!==null&&x.location_precision!=='hidden').length
  const dated=items.filter(x=>x.editorial_status==='published'&&x.event_date).length
  return <div className="map-editor-layout">
    <div className="map-editor-stats"><div><MapPin size={16}/><b>{mapped}</b><span>lieux visibles sur la carte</span></div><div><CalendarDays size={16}/><b>{dated}</b><span>dates dans la chronologie</span></div></div>
    <section className="admin-panel">
      <div className="panel-heading"><div><span className="admin-kicker">ÉDITION ÉDITORIALE</span><h2>Carte et chronologie</h2><p className="document-note">Les dossiers publiés alimentent automatiquement les deux modules. Une date renseigne la chronologie ; des coordonnées avec une précision autorisée ajoutent un point à la carte.</p></div><button className="icon-button" onClick={()=>void load()} title="Actualiser"><RefreshCw size={16}/></button></div>
      <div className="toolbar"><div className="searchbox"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un dossier, une ville…"/></div><span>{filtered.length} dossier(s)</span></div>
      {loading?<p className="empty-state">Chargement…</p>:filtered.map(item=><div className="map-editor-row" key={item.id}>
        <div><b>{item.title}</b><small>{typeLabels[item.entity_type]||item.entity_type} · {statusLabels[item.editorial_status]||item.editorial_status} · {item.city||item.department||item.region||'Lieu non renseigné'}</small></div>
        <span className="map-editor-indicator">{item.event_date?'Date définie':'Sans date'}</span>
        <span className="map-editor-indicator">{item.latitude!==null&&item.location_precision!=='hidden'?'Point cartographié':'Pas sur la carte'}</span>
        <button className="icon-button" onClick={()=>open(item)} aria-label={'Modifier '+item.title}><Pencil size={16}/></button>
      </div>)}
      {!loading&&filtered.length===0&&<p className="empty-state">Aucun dossier correspondant.</p>}
    </section>
    {selected&&<div className="modal-backdrop"><section className="editor-modal map-editor-modal">
      <div className="panel-heading"><div><span className="admin-kicker">CARTE & CHRONOLOGIE</span><h2>{selected.title}</h2></div><button className="icon-button" onClick={()=>setSelected(null)} aria-label="Fermer"><X size={18}/></button></div>
      <form onSubmit={save}>
        <div className="map-editor-section"><h3><CalendarDays size={16}/> Chronologie</h3><div className="form-grid">
          <label>DATE DE L’ÉVÉNEMENT<input type="date" value={form.event_date} onChange={e=>setForm({...form,event_date:e.target.value})}/></label>
          <label>ÉTAT DE L’ÉVÉNEMENT<select value={form.event_status} onChange={e=>setForm({...form,event_status:e.target.value})}>{[['announced','Annoncé'],['confirmed','Confirmé'],['postponed','Reporté'],['cancelled','Annulé'],['unknown','Non confirmé']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        </div></div>
        <div className="map-editor-section"><h3><MapPin size={16}/> Localisation</h3><div className="form-grid">
          <label>TERRITOIRE AFFICHÉ DANS LA CHRONOLOGIE<input value={form.territory} onChange={e=>setForm({...form,territory:e.target.value})} placeholder="Paris, Île-de-France"/></label>
          <label>VILLE<input value={form.city} onChange={e=>setForm({...form,city:e.target.value})} placeholder="Paris"/></label>
          <label>DÉPARTEMENT<input value={form.department} onChange={e=>setForm({...form,department:e.target.value})} placeholder="Paris (75)"/></label>
          <label>RÉGION<input value={form.region} onChange={e=>setForm({...form,region:e.target.value})} placeholder="Île-de-France"/></label>
          <label>LIBELLÉ PUBLIC DU LIEU<input value={form.public_location_label} onChange={e=>setForm({...form,public_location_label:e.target.value})} placeholder="Centre-ville, secteur nord…"/></label>
          <label>LATITUDE<input inputMode="decimal" value={form.latitude} onChange={e=>setForm({...form,latitude:e.target.value})} placeholder="48.8566"/></label>
          <label>LONGITUDE<input inputMode="decimal" value={form.longitude} onChange={e=>setForm({...form,longitude:e.target.value})} placeholder="2.3522"/></label>
          <label>PRÉCISION AFFICHÉE<select value={form.location_precision} onChange={e=>setForm({...form,location_precision:e.target.value as FormState['location_precision']})}><option value="hidden">Masquer le lieu</option><option value="approximate">Position approximative</option><option value="public">Position publique</option></select></label>
        </div><p className="map-editor-help">Pour un lieu sensible, conserve « Masquer le lieu ». Une position approximative doit être décalée manuellement avant publication ; ne saisis pas l’adresse privée d’une personne.</p></div>
        <div className="modal-actions"><button type="button" onClick={()=>setSelected(null)}>ANNULER</button><button className="primary" disabled={busy}><Save size={15}/>{busy?'ENREGISTREMENT…':'ENREGISTRER'}</button></div>
      </form>
    </section></div>}
  </div>
}
