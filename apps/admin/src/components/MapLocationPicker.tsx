import { useEffect, useRef, useState } from 'react'
import { MapPin, Search, LocateFixed } from 'lucide-react'

declare global { interface Window { L?: any } }
export type LocationValue = { address?:string; postal_code?:string; city?:string; department?:string; region?:string; territory?:string; latitude?:number|null; longitude?:number|null; public_location_label?:string }
type Props = { value:LocationValue; onChange:(value:LocationValue)=>void; compact?:boolean }
type Feature = { geometry:{coordinates:[number,number]}; properties:Record<string,any> }
const LEAFLET_CSS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
const LEAFLET_JS='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
let leafletPromise:Promise<any>|null=null
function loadLeaflet(){
 if(window.L)return Promise.resolve(window.L)
 if(leafletPromise)return leafletPromise
 leafletPromise=new Promise((resolve,reject)=>{
  if(!document.querySelector('link[data-leaflet]')){const link=document.createElement('link');link.rel='stylesheet';link.href=LEAFLET_CSS;link.dataset.leaflet='1';document.head.appendChild(link)}
  const existing=document.querySelector<HTMLScriptElement>('script[data-leaflet]')
  if(existing){existing.addEventListener('load',()=>resolve(window.L));existing.addEventListener('error',()=>reject(new Error('Impossible de charger la carte')));return}
  const script=document.createElement('script');script.src=LEAFLET_JS;script.async=true;script.dataset.leaflet='1';script.onload=()=>resolve(window.L);script.onerror=()=>reject(new Error('Impossible de charger la carte'));document.body.appendChild(script)
 })
 return leafletPromise
}
function partsFrom(feature:Feature):LocationValue{
 const p=feature.properties||{},context=String(p.context||'').split(',').map(x=>x.trim())
 const postcode=String(p.postcode||'')
 const citycode=String(p.citycode||'')
 const departmentName=context[1]||''
 const region=context[2]||''
 const deptCode=citycode.startsWith('97')?citycode.slice(0,3):citycode.slice(0,2)
 const department=[deptCode,departmentName].filter(Boolean).join(' — ')
 return {address:p.name&&p.type!=='municipality'?String(p.name):String(p.label||''),postal_code:postcode,city:String(p.city||p.name||''),department,region,territory:[p.city,department].filter(Boolean).join(' · '),latitude:Number(feature.geometry.coordinates[1]),longitude:Number(feature.geometry.coordinates[0]),public_location_label:String(p.city||p.label||'')}
}
export default function MapLocationPicker({value,onChange,compact=false}:Props){
 const mapElement=useRef<HTMLDivElement>(null),map=useRef<any>(null),marker=useRef<any>(null),callback=useRef(onChange)
 const [query,setQuery]=useState([value.address,value.postal_code,value.city].filter(Boolean).join(' '))
 const [results,setResults]=useState<Feature[]>([])
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{callback.current=onChange},[onChange])
 useEffect(()=>{
  let active=true
  loadLeaflet().then(L=>{
   if(!active||!mapElement.current||map.current)return
   const lat=value.latitude??46.603354,lon=value.longitude??1.888334
   const m=L.map(mapElement.current,{scrollWheelZoom:true}).setView([lat,lon],value.latitude?15:5)
   L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m)
   map.current=m
   if(value.latitude!=null&&value.longitude!=null)marker.current=L.marker([value.latitude,value.longitude],{draggable:true}).addTo(m)
   if(marker.current)marker.current.on('dragend',()=>{const p=marker.current.getLatLng();void reverse(p.lat,p.lng)})
   m.on('click',(event:any)=>{void reverse(event.latlng.lat,event.latlng.lng)})
   setTimeout(()=>m.invalidateSize(),150)
  }).catch(e=>setError(e.message))
  return()=>{active=false;if(map.current){map.current.remove();map.current=null;marker.current=null}}
 },[])
 useEffect(()=>{
  if(!map.current||value.latitude==null||value.longitude==null)return
  const L=window.L,p=[value.latitude,value.longitude]
  if(!marker.current)marker.current=L.marker(p,{draggable:true}).addTo(map.current)
  else marker.current.setLatLng(p)
  marker.current.off('dragend').on('dragend',()=>{const x=marker.current.getLatLng();void reverse(x.lat,x.lng)})
  map.current.setView(p,Math.max(map.current.getZoom(),14))
 },[value.latitude,value.longitude])
 async function apply(feature:Feature){
  const next=partsFrom(feature)
  callback.current({...value,...next})
  setQuery(String(feature.properties?.label||''))
  setResults([])
  if(map.current){const p=feature.geometry.coordinates;map.current.setView([p[1],p[0]],16);const L=window.L;if(!marker.current)marker.current=L.marker([p[1],p[0]],{draggable:true}).addTo(map.current);else marker.current.setLatLng([p[1],p[0]]);marker.current.off('dragend').on('dragend',()=>{const x=marker.current.getLatLng();void reverse(x.lat,x.lng)})}
 }
 async function searchPlace(e?:React.FormEvent){
  e?.preventDefault();if(!query.trim())return
  setBusy(true);setError('')
  try{const response=await fetch('https://data.geopf.fr/geocodage/search/?q='+encodeURIComponent(query)+'&limit=6');if(!response.ok)throw new Error('Service de localisation indisponible');const data=await response.json();setResults(data.features||[]);if(!data.features?.length)setError('Aucun lieu trouvé. Essaie avec une adresse plus précise.');else if(data.features.length===1)await apply(data.features[0])}
  catch(e){setError(e instanceof Error?e.message:'Erreur de recherche')}finally{setBusy(false)}
 }
 async function reverse(lat:number,lon:number){
  setBusy(true);setError('')
  try{const response=await fetch('https://data.geopf.fr/geocodage/reverse/?lon='+lon+'&lat='+lat+'&limit=1');if(!response.ok)throw new Error('Adresse introuvable pour ce point');const data=await response.json(),feature=data.features?.[0];if(!feature)throw new Error('Aucune adresse trouvée à cet endroit');await apply(feature)}
  catch(e){callback.current({...value,latitude:lat,longitude:lon});setError(e instanceof Error?e.message:'Point placé, mais adresse non retrouvée')}
  finally{setBusy(false)}
 }
 return <div className={'map-location-picker '+(compact?'compact':'')}>
  <div className="map-location-search"><form onSubmit={searchPlace}><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher une adresse, un lycée ou une commune…"/><button type="submit" disabled={busy}><Search size={15}/>{busy?'RECHERCHE':'RECHERCHER'}</button></form>{results.length>1&&<div className="map-location-results">{results.map((f,i)=><button type="button" key={i} onClick={()=>void apply(f)}><MapPin size={14}/><span>{f.properties?.label||'Lieu sans nom'}</span></button>)}</div>}</div>
  <div className="map-location-map-wrap"><div ref={mapElement} className="map-location-map"/><div className="map-location-hint"><LocateFixed size={13}/> Clique sur la carte ou déplace le repère pour préciser l’emplacement.</div></div>
  <div className="map-location-status">{value.latitude!=null&&value.longitude!=null?<span>Point : {Number(value.latitude).toFixed(5)}, {Number(value.longitude).toFixed(5)}</span>:<span>Aucun point sélectionné</span>}{error&&<span className="map-location-error">{error}</span>}</div>
 </div>
}
