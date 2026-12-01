// Fuente única de los escudos para La Quiniela y El Quinigol.
// El catálogo público se carga una sola vez; una sincronización de partidos
// no puede volver a imponer una URL histórica si existe un logo contrastado.
const VERIFIED_IDS=Object.freeze({
  "CD ALCOYANO":6585,
  "MALLORCA":2826
});
const catalog=new Map();
let catalogPromise=null;

function normalize(name=""){
  return String(name||"")
    .replace(/\s*\([MF]\)\s*$/i,"")
    .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toUpperCase().replace(/\./g,"")
    .replace(/\s+/g," ").trim();
}
function httpsUrl(value){
  const raw=String(value||"").trim();
  if(!raw)return "";
  try{
    const parsed=new URL(raw);
    return parsed.protocol==="https:"?parsed.href:"";
  }catch{return ""}
}
function sofaLogo(id){
  return "https://api.sofascore.app/api/v1/team/"+id+"/image";
}
function scoreForCatalog(row){
  const id=Number(row?.sofascore_team_id);
  const url=httpsUrl(row?.logo_url);
  if(id>0&&id<2000000000)return {url:sofaLogo(id),score:3};
  if(!url)return null;
  return {url,score:/espncdn\.com/i.test(url)?2:1};
}
export function loadTeamLogoCatalog(sb){
  if(!catalogPromise){
    catalogPromise=Promise.resolve(
      sb.from("team_catalog").select("sofascore_team_id,canonical_name,logo_url")
    ).then(({data,error})=>{
      if(error)throw error;
      for(const row of data||[]){
        const key=normalize(row.canonical_name);
        const item=scoreForCatalog(row);
        if(key&&item&&(!catalog.has(key)||catalog.get(key).score<item.score)){
          catalog.set(key,item);
        }
      }
      return catalog.size;
    }).catch(error=>{
      console.warn("No se pudo cargar el catálogo de escudos:",error);
      return 0;
    });
  }
  return catalogPromise;
}
export function teamLogoSources(name,oldUrl="",supabaseUrl=""){
  const key=normalize(name);
  // Los equipos femeninos no comparten forzosamente el escudo/ID del masculino.
  const female=/\(\s*F\s*\)\s*$/i.test(String(name||""));
  const fixedId=!female?VERIFIED_IDS[key]:null;
  const preferred=fixedId?sofaLogo(fixedId):(!female&&catalog.get(key)?.score===3?catalog.get(key).url:"");
  const historic=httpsUrl(oldUrl);
  const catalogUrl=!female?catalog.get(key)?.url||"":"";
  const base=httpsUrl(supabaseUrl).replace(/\/$/,"");
  const sources=[];
  const add=url=>{if(url&&!sources.includes(url))sources.push(url)};
  for(const candidate of [preferred,historic,catalogUrl]){
    const url=httpsUrl(candidate);
    if(!url)continue;
    const sofa=url.match(/^https:\/\/(?:api|img)\.sofascore\.app\/api\/v1\/team\/(\d+)\/image(?:[?#].*)?$/i);
    if(sofa&&base){
      add(base+"/storage/v1/object/public/quiniela-web/logos/team/"+sofa[1]+".webp");
      add(base+"/functions/v1/logo-proxy?kind=team&id="+sofa[1]+"&v=3");
    }
    add(url);
  }
  return sources;
}
