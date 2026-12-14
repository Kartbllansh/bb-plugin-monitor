// A native editable .docx. The archive is built locally from the selected rows.
function makeWordDocument(rows, data, order, editionFilter, searchText){
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const wp='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 const ns=' xmlns:w="'+wp+'" xmlns:r="'+rel+'"';
 const safe=s=>esc(String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uD800-\uDFFF\uFFFE\uFFFF]/gu,''));
 const node=(name,attrs,inner)=>'<'+name+attrs+'>'+inner+'</'+name+'>';
 const relationship=(id,kind,target,external=false)=>'<Relationship Id="'+id+'" Type="'+rel+'/'+kind+'" Target="'+safe(target)+'"'+(external?' TargetMode="External"':'')+'/>';
 const relFile=all=>xml+node('Relationships',' xmlns="'+pkg+'"',all.join(''));
 const docRels=[relationship('styles','styles','styles.xml'),relationship('footer','footer','footer1.xml')];
 const footRels=[];
 const ids=new Map(rows.map((x,i)=>[x.id,{x,i:i+1}]));
 const heading=topics[data.topic], demoCopy=data.demo;
 const t=(s,fmt='')=>'<w:r>'+(fmt?'<w:rPr>'+fmt+'</w:rPr>':'')+'<w:t xml:space="preserve">'+safe(s)+'</w:t></w:r>';
 const bold='<w:b/>',color=c=>'<w:color w:val="'+c+'"/>';
 const link=(key,label,ink='904225')=>data.fixture&&key.startsWith('src')?t(label):'<w:hyperlink r:id="'+key+'" w:history="1">'+t(label,color(ink)+'<w:u w:val="single"/>')+'</w:hyperlink>';
 const p=(style,content,keep=false)=>'<w:p><w:pPr><w:pStyle w:val="'+style+'"/>'+(keep?'<w:keepNext/>':'')+'</w:pPr>'+content+'</w:p>';
 const family=(font,sz,col,heavy)=>'<w:rFonts w:ascii="'+font+'" w:hAnsi="'+font+'" w:cs="'+font+'"/>'+(heavy?bold:'')+color(col)+'<w:sz w:val="'+sz+'"/><w:szCs w:val="'+sz+'"/><w:lang w:val="ru-RU"/>';
 function style(id,name,size,col,before,after,flags='',font='Arial',level=-1){
  const first=id==='Normal';
  return '<w:style w:type="paragraph" '+(first?'w:default="1" ':'')+'w:styleId="'+id+'"><w:name w:val="'+name+'"/>'+
   (first?'':'<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>')+'<w:qFormat/><w:pPr>'+
   (flags.includes('k')?'<w:keepNext/>':'')+(flags.includes('l')?'<w:keepLines/>':'')+'<w:widowControl/>'+
   (id==='Footer'?'<w:tabs><w:tab w:val="right" w:pos="9638"/></w:tabs>':'')+
   '<w:spacing w:before="'+before+'" w:after="'+after+'" w:line="'+(size>=28?251:269)+'" w:lineRule="auto"/>'+
   (id==='Thesis'?'<w:ind w:left="395" w:hanging="395"/>':'')+
   (level>=0?'<w:outlineLvl w:val="'+level+'"/>':'')+
   '</w:pPr><w:rPr>'+family(font,size,col,flags.includes('b'))+'</w:rPr></w:style>'
 }
 const serif='Times New Roman';
 const styles=xml+'<w:styles'+ns+'>'+
  style('Normal','Normal',24,'242326',0,115,'',serif)+
  style('Mast','Издание',18,'944629',0,85,'bkl')+
  style('Title','Title',46,'222123',0,100,'bkl',serif)+
  style('Details','Сведения о подборке',20,'5C5B60',0,95,'l')+
  style('Heading1','heading 1',34,'252226',225,120,'bkl',serif,0)+
  style('Heading2','heading 2',29,'211F20',40,100,'bkl',serif,1)+
  style('Source','Источник и время',19,'625F60',210,45,'kl')+
  style('Reason','Обоснование оценки',20,'594779',0,110,'l')+
  style('Note','Примечание',19,'804627',0,95,'l')+
  style('Thesis','Тезис',24,'2A2630',20,105,'l',serif)+
  style('Footer','footer',17,'6B686C',0,0)+
  '</w:styles>';
 function date(ms){return format(ms,{day:'2-digit',month:'2-digit',year:'numeric'})}
 const briefRows=data.brief||[];
 const includeBrief=!!briefRows.length&&briefRows.every(b=>b.ids.every(id=>ids.has(id)))&&
   (Array.isArray(data.briefIds)?data.briefIds.every(id=>ids.has(id)):rows.length===data.items.length);
 const rankCount=rows.filter(x=>data.rank?.[x.id]).length;
 for(const {x,i} of ids.values()){
  if(!allowed(x))throw Error('Источник не распознан');
  if(!data.fixture)docRels.push(relationship('src'+i,'hyperlink',new URL(x.url).href,true))
 }
 const body=[];
 const para=(...args)=>body.push(p(...args));
 para('Mast',t('МОНИТОР     /     '+(demoCopy?'ПРИМЕР ПОДБОРКИ':'ОБЗОР ПУБЛИКАЦИЙ')));
 para('Title',t(heading));
 if(data.fixture)para('Note',t('Учебный пример. Все события вымышлены.'));
 const when=date(data.start)+' '+hh(data.start)+' – '+(day(data.start)===day(data.end)?'':date(data.end)+' ')+hh(data.end)+' МСК';
 para('Details',t(when+'     ·     '+numberText(rows.length)),true);
 const filters=[];
 if(editionFilter)filters.push(editions[editionFilter]);
 if(searchText)filters.push('Поиск по фразе «'+searchText+'»');
 if(filters.length)para('Details',t(filters.join('   ·   ')),true);
 if(demoCopy)para('Note',t('Демонстрационная подборка. В документе приведены краткие пересказы публикаций.'),true);
 else{
  const alerts=[];
  for(const s of editionFilter?[editionFilter]:data.sources){
   const info=data.stats?.[s];if(!info)continue;
   if(info.interrupted)alerts.push(editions[s]+' — проверка прервана.');
   else if(info.failed)alerts.push(editions[s]+' — '+(info.reason||'не удалось загрузить ленты.'));
   else if(info.warnings?.length)alerts.push(editions[s]+' — возможны пропуски в лентах.')
  }
  if(alerts.length)para('Note',t('Охват неполный. '+alerts.join(' ')),true)
 }
 if(rankCount||data.eventGrades){
  const scoreInfo=(order==='rank'?'По убыванию приоритета. ':'')+'Оценки ИИ получили '+rankCount+' из '+rows.length+'.';
  para('Details',t(data.eventGrades?'Оценено событий: '+Object.keys(data.eventGrades).length+'.':scoreInfo)+(data.goal?t(' Цель · ',bold)+t(data.goal):''),true)
 }
 if(includeBrief){
  para('Heading1',t('Утренняя сводка'));
  const scope=data.briefCount?numberText(data.briefCount):'публикации подборки';
  para('Details',t('Подготовлено с помощью ИИ. В основе сводки — '+scope+'.'),true);
  briefRows.forEach((v,j)=>{
   const refs=v.ids.map(id=>{const {x,i}=ids.get(id);return link('src'+i,(pub(x)+' · '+hh(x.time)).replaceAll(' ','\u00a0'),'594779')});
   para('Thesis',t((j+1)+'.  ',bold+color('594779'))+t(v.text)+t('   ')+refs.join(t('   ')))
  })
 }
 if(includeBrief)para('Heading1',t('Публикации'));
 for(const {x,i} of ids.values()){
  const event=data.exportGroups?.find(g=>g.rows[0].id===x.id);
  if(event){para('Heading1',t(event.title));para('Details',t(event.text));const r=data.eventGrades?.[event.id];
   if(r){para('Reason',t(r.score+' / 100 · '+r.reason+' '+r.known+' '+r.confidence+' '+r.watch));for(const ref of r.refs)if(ids.has(ref.id))para('Reason',t('«'+ref.quote+'» · ')+link('src'+ids.get(ref.id).i,pub(ids.get(ref.id).x)));}}
  const grade=data.rank?.[x.id];
  const lead=clean(x.lead),chunks=x.text.trim().split(/\r?\n+/).map(clean).filter(Boolean);
  if(lead&&lead!==clean(x.title)&&!clean(x.text).startsWith(lead))chunks.unshift(lead);
  const partial=!demoCopy&&x.status!=='full';
  const lines=chunks.filter((v,j)=>v!==clean(x.title)&&(j===0||v!==chunks[j-1]));
  const source=link('src'+i,pub(x))+t('    ·    '+date(x.time)+' в '+hh(x.time));
  para('Source',source+(grade?t('     '+grade.score+' / 100',bold+color('594779')):''));
  para('Heading2',t(x.title));
  if(grade){para('Reason',t(grade.reason),true);if(grade.known)para('Reason',t(grade.known+' '+grade.confidence),true);
   for(const r of grade.refs||[])if(ids.has(r.id))para('Reason',t('«'+r.quote+'» · ')+link('src'+ids.get(r.id).i,pub(ids.get(r.id).x)));
   if(grade.watch)para('Reason',t('За чем следить. '+grade.watch));}
  if(partial)para('Note',t(x.issue||fullInfo[x.status]||statusText[x.status]),!!lines.length);
  if(!grade&&!partial&&!lines.length)para('Details',link('src'+i,'Открыть в издании'));
  const short=lines.join(' ').length<530;
  lines.forEach((line,j)=>para('Normal',t(line),short&&j<lines.length-1))
 }
 const section='<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1250" w:left="1134" w:header="610" w:footer="640" w:gutter="0"/></w:sectPr>';
 const content=xml+'<w:document'+ns+'><w:body>'+body.join('')+section+'</w:body></w:document>';
 footRels.push(relationship('site','hyperlink','https://arg.tools/',true),relationship('tg','hyperlink','https://t.me/kartbllansh',true));
 const page='<w:r><w:tab/></w:r><w:fldSimple w:instr=" PAGE ">'+t('1')+'</w:fldSimple>';
 const footer=xml+'<w:ftr'+ns+'>'+p('Footer',link('site','ARG Tools','585457')+t('    ·    Артём Марков    ·    ')+link('tg','@kartbllansh','585457')+page)+'</w:ftr>';
 const types=xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
  [['document','document.main'],['styles','styles'],['footer1','footer']].map(([path,kind])=>'<Override PartName="/word/'+path+'.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.'+kind+'+xml"/>').join('')+'</Types>';
 return {blob:zipOfficeParts({'[Content_Types].xml':types,'_rels/.rels':relFile([relationship('main','officeDocument','word/document.xml')]),
  'word/document.xml':content,'word/_rels/document.xml.rels':relFile(docRels),'word/styles.xml':styles,
  'word/footer1.xml':footer,'word/_rels/footer1.xml.rels':relFile(footRels)}),includeBrief}
}

async function exportWord(){
 const gs=eventView&&groups?visibleGroups():null;
 const rows=gs?gs.flatMap(g=>g.rows):selected();
 if(!rows.length||busy)return;
 const btn=$('#word');btn.disabled=true;
 try{
  const data={...batch,exportGroups:gs,eventGrades:activeRank?.eventGrades};
  if(!activeBrief&&lastBrief){data.brief=lastBrief.items.map(f=>({text:f.text,ids:f.refs.map(r=>r.id)}));data.briefIds=lastBrief.ids;}
  const {blob,includeBrief}=makeWordDocument(rows,data,sorting,filter,clean($('#query').value));
  await bridge('download',{name:'Монитор — '+topics[batch.topic]+' — '+day(batch.end)+(gs?' — События':'')+'.docx',data:await blob.arrayBuffer()});
  notice(data.brief?.length&&!includeBrief?'Документ готов. Сводка относится к другой выборке и не включена.':'Документ Word готов · '+numberText(rows.length))
 }catch{notice('Не удалось создать документ Word. Сохраните подборку через меню «Подборки».')}
 finally{btn.disabled=false}
}
