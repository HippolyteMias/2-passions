import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, RefreshCw, ExternalLink, Check, X, Pause, Play, Brain, TrendingUp } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Feed = { id:string; name:string; feed_url:string; publisher:string|null; topic:string|null; enabled:boolean; last_checked_at:string|null; last_error:string|null }
type Item = { id:string; watch_source_id:string; title:string; item_url:string|null; summary:string|null; excerpt?:string|null; published_at:string|null; status:string; created_source_id:string|null; watch_sources?:{name:string;publisher?:string|null;topic?:string|null} }
type Feedback = { id:string; action:string; item_title:string|null; publisher:string|null; topic:string|null; tokens:string[]; created_at:string }
const topics = ['Mobilisations lycéennes','Mobilisations étudiantes','Mobilisations nationales','Annonces du gouvernement','Politique nationale','Actualité générale']
const stopWords = new Set('avec dans pour contre cette celui celle leurs leur alors après avant entre depuis selon sous vers chez sans plus très être avoir faire sont était comme dont nous vous ils elles une des les aux du de la le un et ou en sur par est au ce ces son sa ses qui que quoi'.split(' '))
function tokensOf(value:string){return [...new Set(value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/[a-z0-9]{4,}/g)||[])].filter(x=>!stopWords.has(x)).slice(0,40)}
function normalizeWatchText(value:string){return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function watchCategories(title:string,context:string){
  const headline=normalizeWatchText(title), body=normalizeWatchText(context), all=headline+' '+body
  const action=/\b(mobilis\w*|blocag\w*|bloqu\w*|blocus|occup\w*|manifest\w*|grev\w*|rassemblement\w*|assemblee generale|cort\w*|evacu\w*|protest\w*|sit.in|interpellation\w*)\b/.test(all)
  const lycee=/\b(lycee|lyceen|lyceenne|lycees|lyceens|lyceennes)\b/.test(all)
  const student=/\b(etudiant\w*|universit\w*|faculte\w*|campus|crous|unef|fage)\b/.test(all)
  const government=/\b(gouvernement|premier ministre|ministre\w*|elysee|matignon|annonce\w*|decret\w*|reforme\w*|budget|mesure\w*|plan\w*|projet de loi)\b/.test(all)
  const politics=/\b(politique|assemblee nationale|senat|deput\w*|parlement\w*|presidentielle|president\w*|parti\w*|49[.]3|motion de censure|budget)\b/.test(all)
  const nationalAction=action&&!lycee&&!student
  const categories:string[]=[]
  if(lycee&&action)categories.push('Mobilisations lycéennes')
  if(student&&action)categories.push('Mobilisations étudiantes')
  if(nationalAction)categories.push('Mobilisations nationales')
  if(government&&( /\b(annonce\w*|decret\w*|reforme\w*|budget|mesure\w*|plan\w*|projet de loi|presente\w*)\b/.test(all) || lycee || student))categories.push('Annonces du gouvernement')
  if(politics)categories.push('Politique nationale')
  return categories
}
function isRelevantWatchItem(title:string,context:string,topic?:string|null){
  const categories=watchCategories(title,context)
  if(topic&&topic!=='Actualité générale')return categories.includes(topic)
  return categories.length>0
}
function baseScore(value:string,topic:string|null){
  const t=value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  let score=0
  const rules:[RegExp,number][]=[
    [/\b(lyceen|lyceenne|lycee|blocus|blocage lyceen|mobilisation lyceenne|assemblee generale lyceenne)\w*/g,16],
    [/\b(etudiant|etudiante|universite|faculte|campus|crous|syndicat etudiant)\w*/g,9],
    [/\b(manifestation|mobilisation|greve|blocage|occupation|rassemblement|cort[eè]ge)\w*/g,7],
    [/\b(reforme|gouvernement|assemblee nationale|senat|ministere|election|parti politique|presidentielle)\w*/g,4],
    [/\b(police|violence policiere|garde a vue|repression|liberte publique|droit de manifester)\w*/g,5],
    [/\b(education nationale|education|parcoursup|bac|professeur|enseignant|enseignement)\w*/g,5],
    [/\b(football|transfert|people|celebrite|cuisine|promotion|shopping)\w*/g,-5]
  ]
  for(const [re,n] of rules){const matches=t.match(re);if(matches)score+=matches.length*n}
  if(topic==='Mobilisations lycéennes')score+=16
  else if(topic==='Mobilisations étudiantes')score+=12
  else if(topic==='Mobilisations nationales')score+=10
  else if(topic==='Annonces du gouvernement')score+=8
  else if(topic==='Politique nationale')score+=6
  else if(topic==='Actualité générale')score+=2
  return score
}
const labels:Record<string,string>={pending:'À examiner',in_review:'En examen',kept:'Conservé',ignored:'Ignoré'}
export default function WatchCenter({ profileId, canEdit, onMessage }:{profileId:string;canEdit:boolean;onMessage:(message:string)=>void}) {
  const [feeds,setFeeds]=useState<Feed[]>([])
  const [items,setItems]=useState<Item[]>([])
  const [feedback,setFeedback]=useState<Feedback[]>([])
  const [loading,setLoading]=useState(false)
  const [busy,setBusy]=useState(false)
  const [name,setName]=useState('')
  const [url,setUrl]=useState('')
  const [publisher,setPublisher]=useState('')
  const [topic,setTopic]=useState('Actualité générale')
  const [filter,setFilter]=useState('all')
  const load=useCallback(async()=>{
    if(!supabase)return
    setLoading(true)
    const [f,i,h]=await Promise.all([
      supabase.from('watch_sources').select('*').order('created_at',{ascending:false}),
      supabase.from('watch_items').select('*,watch_sources(name,publisher,topic)').order('detected_at',{ascending:false}).limit(250),
      supabase.from('watch_feedback').select('*').order('created_at',{ascending:false}).limit(1000)
    ])
    if(f.error)onMessage('Lecture des flux impossible : '+f.error.message);else setFeeds((f.data||[]) as Feed[])
    if(i.error)onMessage('Lecture de la veille impossible : '+i.error.message);else setItems((i.data||[]) as Item[])
    if(h.error)onMessage('Historique d’apprentissage indisponible : '+h.error.message);else setFeedback((h.data||[]) as Feedback[])
    setLoading(false)
  },[onMessage])
  useEffect(()=>{void load()},[load])
  const learning=useMemo(()=>{
    const positive=new Map<string,number>(),negative=new Map<string,number>(),publishers=new Map<string,number>()
    for(const f of feedback){
      const sign=f.action==='ignored'?-1:1
      for(const token of f.tokens||[]){const map=sign>0?positive:negative;map.set(token,(map.get(token)||0)+1)}
      if(f.publisher){const key=f.publisher.toLocaleLowerCase();publishers.set(key,(publishers.get(key)||0)+sign)}
    }
    return {positive,negative,publishers,ignored:feedback.filter(x=>x.action==='ignored').length,kept:feedback.filter(x=>x.action==='kept'||x.action==='source_added').length}
  },[feedback])
  const ranked=useMemo(()=>items.filter(item=>isRelevantWatchItem(item.title,[item.summary,item.excerpt].filter(Boolean).join(' '),item.watch_sources?.topic||feeds.find(f=>f.id===item.watch_source_id)?.topic)).map(item=>{
    const feed=feeds.find(f=>f.id===item.watch_source_id)
    const source=item.watch_sources
    const text=[item.title,item.summary,item.excerpt].filter(Boolean).join(' ')
    let score=baseScore(text,source?.topic||feed?.topic||null)
    for(const token of tokensOf(text)){score+=(learning.positive.get(token)||0)*3-(learning.negative.get(token)||0)*4}
    const publisher=(source?.publisher||feed?.publisher||source?.name||feed?.name||'').toLocaleLowerCase()
    score+=(learning.publishers.get(publisher)||0)*7
    if(item.status==='ignored')score-=100
    if(item.status==='kept')score+=4
    return {...item,score,feedName:source?.name||feed?.name||'Source surveillée'}
  }).sort((a,b)=>b.score-a.score),[items,feeds,learning])
  const visibleItems=ranked.filter(item=>filter==='all'||(filter==='priority'?item.score>=12&&item.status==='pending':item.status===filter))
  async function record(action:'ignored'|'kept'|'source_added',item:Item,publisherName:string|null,topicName:string|null){
    if(!supabase)return
    const {error}=await supabase.from('watch_feedback').insert({user_id:profileId,watch_item_id:item.id,action,item_title:item.title,publisher:publisherName,topic:topicName,tokens:tokensOf([item.title,item.summary||'',item.excerpt||''].join(' '))})
    if(error)onMessage('Apprentissage non enregistré : '+error.message)
  }
  async function addFeed(e:FormEvent){
    e.preventDefault();if(!supabase||!canEdit)return
    setBusy(true)
    const {data,error}=await supabase.from('watch_sources').insert({name,feed_url:url,publisher:publisher||null,topic,created_by:profileId}).select('id').single()
    if(!error&&data){
      const {error:feedbackError}=await supabase.from('watch_feedback').insert({user_id:profileId,watch_source_id:data.id,action:'source_added',publisher:publisher||name,topic,tokens:tokensOf(name+' '+(publisher||'')+' '+topic)})
      if(feedbackError)onMessage('Source ajoutée, mais apprentissage non enregistré : '+feedbackError.message)
    }
    setBusy(false)
    if(error)onMessage('Ajout du flux impossible : '+error.message)
    else{onMessage('Source ajoutée. La veille apprend que ce type de source t’intéresse.');setName('');setUrl('');setPublisher('');await load()}
  }
  async function run(force=true){
    if(!supabase)return
    setBusy(true);onMessage('Récupération des nouveaux éléments…')
    const {data,error}=await supabase.functions.invoke('watch-sources',{body:{force}})
    setBusy(false)
    if(error)onMessage('Veille non exécutée : '+error.message)
    else{const detected=data?.results?.reduce((n:number,x:any)=>n+(x.detected||0),0)||0;const skipped=data?.results?.reduce((n:number,x:any)=>n+(x.skipped_irrelevant||0),0)||0;onMessage(`Veille terminée : ${detected} article(s) pertinents détecté(s) sur les cinq axes. ${skipped} publication(s) hors sujet écartée(s).`);await load()}
  }
  async function toggleFeed(feed:Feed){if(!supabase)return;const {error}=await supabase.from('watch_sources').update({enabled:!feed.enabled}).eq('id',feed.id);if(error)onMessage('Modification du flux impossible : '+error.message);else await load()}
  async function setStatus(item:Item,status:string){
    if(!supabase)return
    const feed=feeds.find(f=>f.id===item.watch_source_id)
    if(status==='ignored')await record('ignored',item,feed?.publisher||feed?.name||null,feed?.topic||null)
    const {error}=await supabase.from('watch_items').update({status,reviewed_by:profileId,reviewed_at:new Date().toISOString()}).eq('id',item.id)
    if(error)onMessage('Mise à jour impossible : '+error.message);else{onMessage(status==='ignored'?'Élément ignoré. La veille en tiendra compte pour les prochains classements.':'Élément mis à jour.');await load()}
  }
  async function saveAsSource(item:Item){
    if(!supabase)return
    const feed=feeds.find(f=>f.id===item.watch_source_id)
    const {data,error}=await supabase.from('sources').insert({title:item.title,source_url:item.item_url,publisher:feed?.publisher||feed?.name||null,source_type:'article',notes:item.summary||'Élément détecté par la veille automatique.',verification_status:'unverified',created_by:profileId}).select('id').single()
    if(error){onMessage('Création de source impossible : '+error.message);return}
    const {error:feedbackError}=await supabase.from('watch_feedback').insert({user_id:profileId,watch_item_id:item.id,watch_source_id:item.watch_source_id,action:'kept',item_title:item.title,publisher:feed?.publisher||feed?.name||null,topic:feed?.topic||null,tokens:tokensOf([item.title,item.summary||''].join(' '))})
    await supabase.from('watch_items').update({status:'kept',created_source_id:data.id,reviewed_by:profileId,reviewed_at:new Date().toISOString()}).eq('id',item.id)
    onMessage(feedbackError?'Source créée, mais apprentissage non enregistré : '+feedbackError.message:'Source documentaire créée. La veille renforce désormais les sujets et mots-clés associés.')
    await load()
  }
  return <div className="watch-layout watch-personalized">
    <section className="admin-panel">
      <div className="panel-heading"><div><span className="admin-kicker">VEILLE ÉDITORIALE — 2 PASSIONS</span><h2>Mobilisations, gouvernement & politique</h2></div><button className="primary" disabled={busy} onClick={()=>void run(true)}><RefreshCw size={15}/> {busy?'ANALYSE…':'LANCER LA VEILLE'}</button></div>
      <p className="document-note">Veille multi-axes : mobilisations lycéennes, étudiantes et nationales, annonces du gouvernement et politique française. Les flux Google Actualités interrogent directement plusieurs recherches ciblées ; les médias généralistes sont filtrés selon ces mêmes thèmes. Aucun contenu n’est publié automatiquement.</p>
      <div className="watch-learning">
        <div className="watch-learning-title"><Brain size={17}/><div><b>La veille apprend de tes choix</b><small>Les signaux sont enregistrés pour ton compte et influencent le classement.</small></div></div>
        <div className="watch-learning-stats"><span><b>{learning.kept}</b> éléments conservés / sources ajoutées</span><span><b>{learning.ignored}</b> éléments ignorés</span><span><b>{learning.positive.size}</b> mots-clés renforcés</span></div>
        <div className="watch-learning-terms">{[...learning.positive.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([word,n])=><span className="learn-positive" key={word}>+ {word} ({n})</span>)}{[...learning.negative.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([word,n])=><span className="learn-negative" key={word}>− {word} ({n})</span>)}</div>
        {!feedback.length&&<small className="document-note">L’apprentissage commencera dès tes premiers choix. Le classement initial privilégie déjà les mobilisations lycéennes.</small>}
      </div>
      {canEdit&&<form className="feed-form" onSubmit={addFeed}>
        <h3><Plus size={15}/> Ajouter une source à surveiller</h3>
        <label>NOM DE LA SOURCE<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Ex. Collectif de lycéens"/></label>
        <label>URL DU FLUX RSS / ATOM<input required type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://exemple.org/feed.xml"/></label>
        <div className="form-grid"><label>ÉDITEUR<input value={publisher} onChange={e=>setPublisher(e.target.value)} placeholder="Organisation ou média"/></label><label>THÈME PRIORITAIRE<select value={topic} onChange={e=>setTopic(e.target.value)}>{topics.map(x=><option key={x}>{x}</option>)}</select></label></div>
        <button className="primary" disabled={busy}><Plus size={15}/> AJOUTER ET APPRENDRE</button>
      </form>}
      <div className="watch-feed-heading"><h3>Médias et recherches Google suivis ({feeds.length})</h3><small>Google Actualités alimente des recherches thématiques ; les médias généralistes restent filtrés sur les cinq axes.</small></div>
      <div className="watch-feed-list">{feeds.map(feed=><div className="watch-feed" key={feed.id}><div><b>{feed.name}</b><small>{feed.publisher||feed.feed_url} · {feed.topic||'Sans thème'}</small><small>Dernière vérification : {feed.last_checked_at?new Date(feed.last_checked_at).toLocaleString('fr-FR'):'Jamais'}</small>{feed.last_error&&<small className="watch-error">{feed.last_error}</small>}</div><span className={'status-pill '+(feed.enabled?'published':'')}>{feed.enabled?'ACTIF':'PAUSÉ'}</span>{canEdit&&<button className="icon-button" onClick={()=>void toggleFeed(feed)} title={feed.enabled?'Mettre en pause':'Réactiver'}>{feed.enabled?<Pause size={15}/>:<Play size={15}/>}</button>}</div>)}{!feeds.length&&<p className="empty-state">Aucun flux enregistré. Ajoute une adresse RSS ou Atom pour commencer.</p>}</div>
    </section>
    <section className="admin-panel">
      <div className="panel-heading"><div><span className="admin-kicker">DÉTECTIONS CLASSÉES</span><h2>Publications repérées</h2></div><span className="status-pill">{visibleItems.length} résultats</span></div>
      <div className="watch-filters"><button className={filter==='all'?'active':''} onClick={()=>setFilter('all')}>Tout</button><button className={filter==='priority'?'active':''} onClick={()=>setFilter('priority')}><TrendingUp size={13}/> Priorité lycéenne</button><button className={filter==='pending'?'active':''} onClick={()=>setFilter('pending')}>À examiner</button><button className={filter==='kept'?'active':''} onClick={()=>setFilter('kept')}>Conservés</button><button className={filter==='ignored'?'active':''} onClick={()=>setFilter('ignored')}>Ignorés</button></div>
      <div className="watch-items">{visibleItems.map(item=><article className={'watch-item '+(item.score>=12&&item.status==='pending'?'watch-item-priority':'')} key={item.id}>
        <div className="watch-item-meta"><span>{item.feedName}</span><span>{item.published_at?new Date(item.published_at).toLocaleDateString('fr-FR'):'Date inconnue'}</span></div>
        <div className="watch-score-row"><span className="watch-score">{item.score>=12?'PRIORITAIRE':item.score>=5?'PERTINENT':'À QUALIFIER'}</span><span className={'status-pill '+(item.status==='kept'?'published':item.status==='ignored'?'rejected':'review')}>{labels[item.status]||item.status}</span></div>
        <h3>{item.title}</h3><p>{item.summary||item.excerpt||'Aucun extrait disponible dans le flux.'}</p>
        <div className="watch-item-foot"><div className="row-actions">{item.item_url&&<a href={item.item_url} target="_blank" rel="noreferrer" aria-label="Ouvrir l'article"><ExternalLink size={15}/></a>}{canEdit&&item.status!=='kept'&&<button onClick={()=>void saveAsSource(item)}><Check size={14}/> Créer une source</button>}{canEdit&&item.status!=='ignored'&&<button onClick={()=>void setStatus(item,'ignored')}><X size={14}/> Ignorer</button>}{canEdit&&item.status==='pending'&&<button onClick={()=>void setStatus(item,'in_review')}>Examiner</button>}</div></div>
      </article>)}{!visibleItems.length&&<p className="empty-state">Aucun élément dans ce filtre pour le moment.</p>}</div>
      {loading&&<p className="document-note">Actualisation des données…</p>}
    </section>
  </div>
}
