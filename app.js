const $ = s => document.querySelector(s);
// Alguns navegadores restringem localStorage/crypto quando a página é aberta
// diretamente pelo arquivo. Estes fallbacks mantêm o cadastro funcionando.

const memoryStore = {};
const store = {
    get(k, fallback){
        try{
        return JSON.parse(localStorage.getItem(k)) ?? fallback
        } catch{
        return memoryStore[k] ?? fallback
        } },
    set(k,v){ try{localStorage.setItem(k,JSON.stringify(v))}catch{memoryStore[k]=v} }
};

// ID simples e compatível inclusive com navegadores que abrem arquivos locais.
const makeId = () => `fp-${Date.now()}-${Math.floor(Math.random()*1000000000)}`;
let teachers = store.get('fp_teachers', []), events = store.get('fp_events', []);
let institution = store.get('fp_institution', {org:'SECRETARIA MUNICIPAL DE EDUCAÇÃO', school:'ESCOLA MUNICIPAL', city:'', manager:''});
const defaultLessons=['1ª AULA','2ª AULA','3ª AULA','4ª AULA','5ª AULA'];
$('#sheetMonth').value = new Date().toISOString().slice(0,7);

function esc(s=''){
    return String(s).replace(/[&<>"']/g,
        c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])
    )}


function persist(){
    store.set('fp_teachers',teachers);
    store.set('fp_events',events);
    store.set('fp_institution',institution)
}

function lessonFields(values=defaultLessons){
    $('#lessonInputs').innerHTML=values.map((v,i)=>`<input aria-label="Aula ${i+1}" value="${esc(v)}">`).join('')
}

function formatDate(d){
    return new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'}).format(new Date(d+'T00:00:00'))
}

function teacherOptions(){
    let opt=teachers.length?teachers.map(t=>
        `<option value="${t.id}">${esc(t.name)} — ${esc(t.reg)}</option>`).join(''):'<option value="">Cadastre um professor primeiro</option>';
        $('#sheetTeacher').innerHTML=opt
    }

function renderTeachers(){
    teacherOptions();
    $('#teacherList').innerHTML=teachers.length?teachers.map(t=>
        `<div class="item"><div><b>${esc(t.name)}</b><small>${esc(t.reg)} · ${t.level==='ef1'?'Ensino Fundamental I':'Ensino Fundamental II'}</small></div><div><button class="editTeacher" data-id="${t.id}">Editar</button> <button class="icon-btn deleteTeacher" data-id="${t.id}">Excluir</button></div></div>`).join(''):'<p class="hint">Nenhum professor cadastrado.</p>'
    }

function renderEvents(){
    let ordered=[...events].sort((a,b)=>a.date.localeCompare(b.date));$('#eventList').innerHTML=ordered.length?ordered.map(e=>
        `<div class="item">
            <div>
                <b>${formatDate(e.date)} · ${e.type==='holiday'?'Feriado':'Sábado letivo'}</b>
                <small>${esc(e.label)}</small>
            </div>
            <button class="icon-btn deleteEvent" data-id="${e.id}">Excluir</button>
        </div>`).join(''):'<p class="hint">Nenhum evento cadastrado.</p>'
    }

function daysIn(month){
    let [y,m]=month.split('-').map(Number), total=new Date(y,m,0).getDate();
    return Array.from({length:total},(_,i)=>new Date(y,m-1,i+1))
}

function monthText(month){
    return new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00')).toUpperCase()
}

function eventFor(date){
    return events.find(e=>e.date===date.toISOString().slice(0,10))
}

function generate(){
    const teacher=teachers.find(t=>t.id===$('#sheetTeacher').value), month=$('#sheetMonth').value;
    if(!teacher||!month){
        $('#printArea').innerHTML=
        '<p style="padding:30px">Cadastre e selecione um professor para gerar a folha.</p>';
        return
    }

    const lessons=teacher.lessons?.filter(Boolean) || defaultLessons, isEf1=teacher.level==='ef1';

    const holidays=events.filter(e=>e.type==='holiday'&&e.date.startsWith(month)).length, schoolSats=events.filter(e=>e.type==='schoolSaturday'&&e.date.startsWith(month)).length;

    $('#monthSummary').innerHTML=
        `<b>${monthText(month)}</b>
        <br>
        ${holidays} feriado(s) e ${schoolSats} sábado(s) letivo(s) cadastrado(s).`;

        $('#previewNote').textContent=`${teacher.name} · ${monthText(month)}`;
    const columns=isEf1?['DIA','ENTRADA','SAÍDA','RUBRICA','OBSERVAÇÃO']:['DIA',...lessons,'OBSERVAÇÃO'];
    
    const rows=daysIn(month).map(d=>{
        const event=eventFor(d), weekday=d.getDay(), isSat=weekday===6, isSun=weekday===0;
        const off=(isSat&&!event)||isSun||event?.type==='holiday';
        const note=event?.type==='holiday'?event.label:event?.type==='schoolSaturday'?'SÁBADO LETIVO':isSat?'SÁBADO':isSun?'DOMINGO':'';
        
        
        // O SVG é conteúdo da célula (não apenas cor de fundo), portanto também 
        // aparece ao salvar em PDF quando o navegador desativa fundos gráficos.

        const lockedFill=
            '<svg class="blocked-fill" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="100" fill="#ccc"/></svg>';
        
        const cells=columns.slice(1,-1).map(()=>`<td class="${off?'not-signable':''}">${off?lockedFill:''}</td>`).join('');
        
        const day=String(d.getDate()).padStart(2,'0');
        
        const dayCell=off?`<td class="day not-signable">${lockedFill}<span class="cell-label">${day}</span></td>`:`<td class="day">${day}</td>`;
        
        const noteCell=off?`<td class="note not-signable">${lockedFill}<span class="cell-label">${esc(note)}</span></td>`:`<td class="note">${esc(note)}</td>`;
        return `<tr class="${off?'offday ':''}${event?.type==='holiday'?'holiday':''}">${dayCell}${cells}${noteCell}</tr>`;
    }).join('');

    $('#printArea').innerHTML=
    `<div class="sheet-header" style="display:flex; flex-direction: columns; justify-content:center;">
        <img class="header-logo" src="assets/logo-estado.png" alt="Brasão do Estado" style="width: 150px; height:auto;">

        <div class="institution">
            <div>GOVERNO DO ESTADO DO RIO GRANDE DO NORTE</div>
            <div>SECRETARIA DE ESTADO DA EDUCAÇÃO, DO ESPORTE E DO LAZER</div>
            <div>3ª DIRETORIA REGIONAL DE EDUCAÇÃO</div>
            <div class="school-name">ESCOLA ESTADUAL EDMUNDO NEVES DO NASCIMENTO</div>
            <div>LAGOA SALGADA/RN</div>
        </div>

        <img class="header-logo" src="assets/logo-escola.png" alt="Logo da escola" style="width: 150px; height:auto;">
    </div>

    <div class="freq-title">FOLHA DE FREQUÊNCIA: ${monthText(month)}</div>

    <p class="teacher-line">NOME: ${esc(teacher.name)} · MATRÍCULA: ${esc(teacher.reg)}</p>

    <p class="turn-line">TURNO: ${esc($('#sheetShift').value)}</p>

    <table class="attendance">
        <thead>
            <tr>${columns.map((c,i)=>
                `<th class="${i===0?'day':''}">
                ${esc(c)}
                </th>`).join('')}
            </tr>
        </thead>
        <tbody>${rows}</tbody>
    </table>

    <div class="signatures">
        <p>ASSINATURA DO SERVIDOR (A): <span class="line"></span></p>
        <p>ASSINATURA DA GESTÃO: <span class="line"></span></p>
    </div>`;
}

function printableDocument(){
const css=[...document.styleSheets].map(s=>{try{return [...s.cssRules].map(r=>r.cssText).join('')}catch{return ''}}).join('');
const base=location.href.slice(0,location.href.lastIndexOf('/')+1);
return 
    `<!doctype html>
    <html lang="pt-BR">
    <head>
        <meta charset="utf-8">
        <base href="${base}">
        <title>Folha de Frequência</title>
        <style>${css}</style>
    </head>
    <body class="print-window">${$('#printArea').outerHTML}</body>
    </html>`;
}

function openPrintFile(printAsPdf=false){
generate();
const page=window.open('', '_blank');
if(!page){alert('O navegador bloqueou a nova aba. Permita pop-ups para este arquivo e tente novamente.');return}
page.document.open();page.document.write(printableDocument());
page.document.close();
page.focus();
if(printAsPdf){
    page.onload=()=>page.print();
}
}

document.addEventListener('click',e=>{
    let tab=e.target.closest('.tab');
    if(tab){
        document.querySelectorAll('.tab,.tab-content').forEach(x=>x.classList.remove('active'));
        tab.classList.add('active');
        $('#'+tab.dataset.tab).classList.add('active')
    }if(e.target.matches('.deleteTeacher'))
        {teachers=teachers.filter(t=>t.id!==e.target.dataset.id);
            persist();
            renderTeachers();
            generate()
        }if(e.target.matches('.deleteEvent'))
            {events=events.filter(x=>x.id!==e.target.dataset.id);
                persist();
                renderEvents();
                generate()
            }if(e.target.matches('.editTeacher'))
                {let t=teachers.find(x=>x.id===e.target.dataset.id);
                    $('#teacherId').value=t.id;
                    $('#teacherName').value=t.name;
                    $('#teacherReg').value=t.reg;
                    $('#teacherLevel').value=t.level;
                    $('#teacherClass').value=t.className||'';
                    lessonFields(t.lessons);
                    $('#teacherLevel').dispatchEvent(new Event('change'));
                    document.querySelector('[data-tab="professores"]').click()}});

$('#teacherLevel').addEventListener('change',e=>$('#classesConfig').style.display=e.target.value==='ef2'?'block':'none');

function saveTeacher(){
    const status=$('#teacherStatus'), name=$('#teacherName').value.trim(), reg=$('#teacherReg').value.trim();
    status.className='status';
    if(!name || !reg){status.textContent='Informe o nome e a matrícula antes de salvar.';
        status.classList.add('error');
        return} try{
            const id=$('#teacherId').value || makeId();
            const duplicate=teachers.find(item=>item.reg.trim()===reg && item.id!==id);
            if(duplicate){status.textContent=`A matrícula ${reg} já está cadastrada para ${duplicate.name}.`;status.classList.add('error');return}
            const lessonInputs=document.querySelectorAll('#lessonInputs input');
            const teacher={id:id,name:name,reg:reg,level:$('#teacherLevel').value,className:$('#teacherClass').value.trim(),lessons:Array.from(lessonInputs, input=>input.value.trim())};
            const position=teachers.findIndex(item=>item.id===id);
            if(position >= 0) teachers[position]=teacher; 
            else teachers.push(teacher);
            persist();
            renderTeachers();
            $('#sheetTeacher').value=id;
            generate();
            $('#teacherForm').reset();
            $('#teacherId').value='';
            lessonFields();
            $('#classesConfig').style.display='none';
            status.textContent=`Professor(a) ${name} salvo(a) com sucesso.`;

        }catch(error){console.error(error);status.textContent=`Não foi possível salvar: ${error.message || 'erro desconhecido'}.`;
            status.classList.add('error')
        }
    }

$('#saveTeacher').addEventListener('click',saveTeacher);
$('#teacherForm').addEventListener('submit',e=>{e.preventDefault();saveTeacher()});
$('#eventForm').addEventListener('submit',e=>{e.preventDefault();
    let id=$('#eventId').value||makeId(), ev={id,date:$('#eventDate').value,type:$('#eventType').value,label:$('#eventLabel').value.trim()};
    events=events.some(x=>x.id===id)?events.map(x=>x.id===id?ev:x):[...events,ev];
    persist();
    e.target.reset();
    $('#eventId').value='';
    renderEvents();
    generate()});

['sheetTeacher','sheetMonth','sheetShift'].forEach(id=>
    $('#'+id).addEventListener('change',generate));

    $('#btnConfig').onclick=()=>{
        ['org','school','city','manager'].forEach(k=>$('#'+k).value=institution[k]||'');
        $('#configDialog').showModal()
    };

    $('#configForm').addEventListener('submit',()=>{
        institution=Object.fromEntries(['org','school','city','manager'].map(k=>[k,$('#'+k).value.trim()]));
        persist();
        generate()
    });

$('#generate').onclick=generate;

$('#generatePrint').onclick=()=>{generate();
    window.print()
};

$('#downloadPdf').onclick=()=>openPrintFile(true);

lessonFields();

$('#teacherLevel').dispatchEvent(new Event('change'));

renderTeachers();
renderEvents();
generate();