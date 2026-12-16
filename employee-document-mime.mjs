// Byte-based MIME allowlist. Classification is not malware scanning or full decoding.
const formats=Object.freeze({ pdf:'application/pdf', png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg' });
const at=(b,i,seq)=>seq.every((v,j)=>b[i+j]===v);
const ascii=s=>Array.from(s,c=>c.charCodeAt(0));
const PDF=ascii('%PDF-'), EOF=ascii('%%EOF');
const PNG=[137,80,78,71,13,10,26,10];
const IHDR=[0,0,0,13,73,72,68,82];
const IEND=[0,0,0,0,73,69,78,68,174,66,96,130];
function sniff(b){
 if(!(b instanceof Uint8Array))return null;
 if(b.length>=32&&at(b,0,PDF)&&[49,50].includes(b[5])&&b[6]===46&&b[7]>=48&&b[7]<=57&&(b[8]===10||b[8]===13)){
  let end=b.length;
  while(end>Math.max(0,b.length-1024)&&[9,10,12,13,32].includes(b[end-1]))end--;
  if(end>=9&&at(b,end-5,EOF)&&(b[end-6]===10||b[end-6]===13))return formats.pdf;
 }
 if(b.length>=57&&at(b,0,PNG)&&at(b,8,IHDR)&&at(b,b.length-IEND.length,IEND)){
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
  if(d.getUint32(16)>0&&d.getUint32(20)>0)return formats.png;
 }
 if(b.length>=24&&at(b,0,[255,216,255])&&at(b,b.length-2,[255,217])&&b[3]>=192&&b[3]<=254&&b[3]!==216&&b[3]!==217)return formats.jpg;
 return null;
}
export function classifyEmployeeDocument(bytes,filename,declaredType){
 if(typeof filename!=='string'||filename.length>255||/[\\/\x00-\x1f\x7f]/.test(filename))return null;
 const ext=/^.+\.(pdf|png|jpe?g)$/i.exec(filename)?.[1]?.toLowerCase();
 if(!ext)return null;
 const mime=sniff(bytes);
 if(mime!==formats[ext])return null;
 const declared=typeof declaredType==='string'?declaredType.trim().toLowerCase():'';
 if(declared&&declared!=='application/octet-stream'&&declared!==mime)return null;
 return {mime,extension:ext==='jpeg'?'jpg':ext};
}
