import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const target=fileURLToPath(new URL('../assets/',import.meta.url));
await mkdir(target,{recursive:true});
const defs=`<defs>
 <radialGradient id="fur" cx=".27" cy=".18" r=".9"><stop stop-color="#FFFFFA"/><stop offset=".45" stop-color="#F6F0DC"/><stop offset=".82" stop-color="#DFD6BA"/><stop offset="1" stop-color="#C5B897"/></radialGradient>
 <radialGradient id="ear" cx=".25" cy=".2" r=".9"><stop stop-color="#FFFFFB"/><stop offset=".6" stop-color="#F2EBD5"/><stop offset="1" stop-color="#CCBE9C"/></radialGradient>
 <radialGradient id="cheek"><stop stop-color="#EDB5A0" stop-opacity=".65"/><stop offset="1" stop-color="#F2C6AF" stop-opacity="0"/></radialGradient>
 <linearGradient id="sage" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#BED0AC"/><stop offset=".5" stop-color="#9BB58C"/><stop offset="1" stop-color="#718E66"/></linearGradient>
 <linearGradient id="scarfEnd" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#8FAE7E"/><stop offset=".5" stop-color="#B2C99E"/><stop offset="1" stop-color="#8EA87B"/></linearGradient>
 <linearGradient id="wood"><stop stop-color="#C49864"/><stop offset=".3" stop-color="#EACB9D"/><stop offset=".55" stop-color="#F9DDB1"/><stop offset="1" stop-color="#C09765"/></linearGradient>
 <linearGradient id="cover" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#DDD4EC"/><stop offset=".6" stop-color="#BEB2D3"/><stop offset="1" stop-color="#9B8FB3"/></linearGradient>
 <filter id="cast" x="-40%" y="-40%" width="200%" height="220%"><feDropShadow dx="4" dy="7" stdDeviation="4" flood-color="#7E704E" flood-opacity=".2"/></filter>
 <filter id="cloth" x="-30%" y="-40%" width="180%" height="220%"><feDropShadow dx="1" dy="2.4" stdDeviation="1.5" flood-color="#66774F" flood-opacity=".25"/></filter>
 <filter id="soft"><feGaussianBlur stdDeviation="5"/></filter>
</defs>`;
const originalBody='M84 121C84 83 108 61 150 61C190 61 216 84 216 121L215 148C215 167 192 174 150 174C110 174 85 167 84 148Z';
const profileBody='M87 124C85 87 111 64 149 63C180 62 201 78 207 98C219 102 223 111 216 118C213 121 209 123 207 123C213 153 201 174 153 175C111 175 87 164 87 146Z';
function eyes(pose){
 if(pose==='profile')return `<ellipse cx="181" cy="105" rx="3" ry="4.5" fill="#665447"/><circle cx="180.2" cy="103.6" r=".8" fill="#FFF9EB" opacity=".75"/><ellipse cx="192" cy="117" rx="10" ry="6" fill="url(#cheek)"/><path d="M200 115Q203 120 207 116" stroke="#8E7861" stroke-width="1.7" stroke-linecap="round"/>`;
 if(pose==='happy')return `<path d="M127 106Q131 100 135 106M165 106Q169 100 173 106" stroke="#695546" stroke-width="2.3" stroke-linecap="round"/><ellipse cx="117" cy="118" rx="10" ry="6" fill="url(#cheek)"/><ellipse cx="183" cy="118" rx="10" ry="6" fill="url(#cheek)"/><path d="M144 115Q150 126 157 115" stroke="#8E7861" stroke-width="1.9" stroke-linecap="round"/>`;
 const y=pose==='thinking'?102:105;
 return `<ellipse cx="131" cy="${y}" rx="3" ry="4.5" fill="#665447"/><ellipse cx="169" cy="${y}" rx="3" ry="4.5" fill="#665447"/><circle cx="130.2" cy="${y-1.4}" r=".8" fill="#FFF9EB" opacity=".75"/><circle cx="168.2" cy="${y-1.4}" r=".8" fill="#FFF9EB" opacity=".75"/><ellipse cx="117" cy="118" rx="10" ry="6" fill="url(#cheek)"/><ellipse cx="183" cy="118" rx="10" ry="6" fill="url(#cheek)"/><path d="M146 115Q151 122 156 115" stroke="#8E7861" stroke-width="1.8" stroke-linecap="round"/>`;
}
function pencil(pose){
 const angle=pose==='thinking'?39:pose==='profile'?15:28;
 return `<g transform="translate(${pose==='profile'?248:246} 139) rotate(${angle})" filter="url(#cast)"><rect width="12" height="74" rx="4" fill="url(#wood)"/><path d="M0 71L6 91L12 71Z" fill="#DDC6A2"/><path d="M3.5 83L6 91L8.5 83Z" fill="#6D6657"/><path d="M3 6V67" stroke="#FFE7C2" stroke-width="1.1" stroke-linecap="round" opacity=".7"/></g>`;
}
function rabbit(pose){
 const side=pose==='profile';
 const tilt=pose==='thinking'?-12:pose==='happy'?-2:-5;
 const ears=side?`<ellipse cx="145" cy="56" rx="14" ry="30" transform="rotate(-7 145 56)" fill="url(#ear)"/><ellipse cx="172" cy="55" rx="16" ry="31" transform="rotate(18 172 55)" fill="url(#ear)"/>`:`<ellipse cx="115" cy="57" rx="16" ry="30" transform="rotate(${pose==='happy'?-22:-16} 115 57)" fill="url(#ear)"/><ellipse cx="185" cy="56" rx="16" ry="30" transform="rotate(${pose==='happy'?24:16} 185 56)" fill="url(#ear)"/>`;
 const scarf=`<g filter="url(#cloth)"><path d="M99 133C124 138 174 136 201 131C212 129 214 143 203 147C175 153 123 155 99 149C89 147 89 133 99 133Z" fill="url(#sage)"/><path d="M179 145L196 143L200 170C201 178 182 181 182 172Z" fill="url(#scarfEnd)"/><path d="M99 136C123 140 170 138 198 134" stroke="#D8E7C6" stroke-width="2" stroke-linecap="round" opacity=".6"/></g>`;
 const book=pose==='reading'?`<g transform="rotate(7 151 149)" filter="url(#cloth)"><rect x="126" y="125" width="48" height="48" rx="5" fill="url(#cover)"/><path d="M132 128V169" stroke="#9A8BB4" stroke-width="4"/><path d="M143 139H161M143 145H158" stroke="#FCF8EF" stroke-width="2.3" stroke-linecap="round"/><path d="M163 125V137L167 134L171 137V125Z" fill="#E0B1A2"/></g><ellipse cx="124" cy="149" rx="7" ry="10" fill="url(#fur)" transform="rotate(-14 124 149)"/><ellipse cx="178" cy="150" rx="7" ry="10" fill="url(#fur)" transform="rotate(14 178 150)"/>`:'';
 const hands=pose==='happy'?`<ellipse cx="87" cy="124" rx="8" ry="14" fill="url(#fur)" transform="rotate(-36 87 124)"/><ellipse cx="214" cy="118" rx="8" ry="14" fill="url(#fur)" transform="rotate(35 214 118)"/>`:pose==='thinking'?`<ellipse cx="178" cy="130" rx="8" ry="12" fill="url(#fur)" transform="rotate(-23 178 130)"/>`:'';
 const stars=pose==='happy'?`<path d="M75 92L78 99L85 102L78 105L75 112L72 105L65 102L72 99Z" fill="#C7B488"/><path d="M250 73L252 79L258 81L252 83L250 89L248 83L242 81L248 79Z" fill="#B1C59F"/>`:'';
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 260" fill="none">${defs}<ellipse cx="162" cy="222" rx="69" ry="8" fill="#897956" opacity=".17" filter="url(#soft)"/>${stars}<g transform="translate(10 35) rotate(${tilt} 150 120)"><g filter="url(#cast)">${ears}<path d="${side?profileBody:originalBody}" fill="url(#fur)"/><path d="M96 111C101 89 117 78 130 75" stroke="#FFFFFC" stroke-width="3.5" stroke-linecap="round" opacity=".4"/>${pose==='happy'?hands:''}</g>${eyes(pose)}${scarf}${pose==='thinking'?hands:''}${book}</g>${pose==='reading'?'':pencil(pose)}</svg>\n`;
}
for(const [pose,file] of Object.entries({welcome:'mongle-rabbit.svg',thinking:'mongle-rabbit-thinking.svg',profile:'mongle-rabbit-profile.svg',happy:'mongle-rabbit-happy.svg',reading:'mongle-rabbit-reading.svg'}))await writeFile(target+file,rabbit(pose));
console.log('Built 5 small-eyed rabbit poses.');
