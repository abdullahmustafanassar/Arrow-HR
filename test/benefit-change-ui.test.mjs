import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const script=readFileSync(new URL('../public/portal-workflows.js',import.meta.url),'utf8');
const ui=runInNewContext(script+'\nworkforceUI');
const enrollment={id:'fictional-enrollment',title:'Wellness',status:'enrolled',own:true,data:{kind:'enrollment'}};
const pending={id:'fictional-change',title:'Wellness',status:'change-requested',own:true,data:{kind:'benefit-change',enrollmentId:enrollment.id}};
function render(records,admin=false,ar=false){
 return ui.render('benefits',{L:(en,a)=>ar?a:en,esc:String,rows:()=>records,admin:()=>admin,elevated:()=>admin,heading:()=>'',info:x=>x,card:(title,body)=>title+body,btn:(label,action)=>label+' '+action});
}
test('benefits change form localizes and only shows owner or administrator actions',()=>{
 assert.match(render([enrollment],false,true),/طلب تغيير المزايا/);
 assert.match(render([enrollment]),/name="eventOn" type="date" required/);
 assert.doesNotMatch(render([{...enrollment,own:false}],true),/request-benefit-change/);
 assert.match(render([enrollment,pending]),/awaiting HR review/);
 assert.match(render([enrollment,pending]),/workforce:withdraw-benefit-change/);
 assert.doesNotMatch(render([enrollment,pending]),/workforce:approve-benefit-change/);
 assert.match(render([{...pending,own:false}],true),/workforce:approve-benefit-change/);
 assert.doesNotMatch(render([{...pending,own:false}],true),/workforce:withdraw-benefit-change/);
});
