/* Atalho para selecionar um único elemento HTML pelo seletor CSS. */
const $ = (selector) => document.querySelector(selector);

/*
 * Armazenamento dos dados no navegador.
 * Se o navegador impedir o localStorage para arquivos locais, os dados ficam
 * temporariamente na memória enquanto a página permanecer aberta.
 */
const memoryStore = {};
const store = {
  get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return memoryStore[key] ?? fallback;
    }
  },

  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      memoryStore[key] = value;
    }
  }
};

/* Cria identificadores simples para professores e eventos. */
const makeId = () => `fp-${Date.now()}-${Math.floor(Math.random() * 1000000000)}`;

/* Dados carregados quando a página abre. */
let teachers = store.get('fp_teachers', []);
let events = store.get('fp_events', []);
let institution = store.get('fp_institution', {
  org: 'SECRETARIA MUNICIPAL DE EDUCAÇÃO',
  school: 'ESCOLA MUNICIPAL',
  city: '',
  manager: ''
});

/* Colunas padrão usadas na ficha de ponto por aula. */
const defaultLessons = ['1ª AULA', '2ª AULA', '3ª AULA', '4ª AULA', '5ª AULA'];

/* Preenche o seletor de mês com o mês atual. */
$('#sheetMonth').value = new Date().toISOString().slice(0, 7);

/* Escapa textos antes de inseri-los como HTML, evitando quebra de marcação. */
function esc(value = '') {
  const replacements = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  return String(value).replace(/[&<>"']/g, (character) => replacements[character]);
}

/* Salva todos os grupos de dados no navegador. */
function persist() {
  store.set('fp_teachers', teachers);
  store.set('fp_events', events);
  store.set('fp_institution', institution);
}

/* Cria o download de um arquivo de texto, como o backup JSON. */
function downloadFile(filename, content, type) {
  const link = document.createElement('a');
  const file = new Blob([content], { type });

  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/* Converte uma data AAAA-MM-DD para o formato brasileiro. */
function formatDate(date) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00`)
  );
}

/* Preenche o seletor de professor na área de geração da folha. */
function teacherOptions() {
  const options = teachers.length
    ? teachers
      .map((teacher) => `<option value="${teacher.id}">${esc(teacher.name)} — ${esc(teacher.reg)}</option>`)
      .join('')
    : '<option value="">Cadastre um professor primeiro</option>';

  $('#sheetTeacher').innerHTML = options;
}

/* Atualiza a lista visual de professores e também o seletor principal. */
function renderTeachers() {
  teacherOptions();

  $('#teacherList').innerHTML = teachers.length
    ? teachers
      .map((teacher) => `
        <div class="item">
          <div>
            <b>${esc(teacher.name)}</b>
            <small>${esc(teacher.reg)}${teacher.className ? ` · ${esc(teacher.className)}` : ''}</small>
          </div>
          <div>
            <button class="editTeacher" data-id="${teacher.id}">Editar</button>
            <button class="icon-btn deleteTeacher" data-id="${teacher.id}">Excluir</button>
          </div>
        </div>
      `)
      .join('')
    : '<p class="hint">Nenhum professor cadastrado.</p>';
}

/* Atualiza a lista visual de feriados e sábados letivos. */
function renderEvents() {
  const orderedEvents = [...events].sort((first, second) => first.date.localeCompare(second.date));

  $('#eventList').innerHTML = orderedEvents.length
    ? orderedEvents
      .map((event) => `
        <div class="item">
          <div>
            <b>${formatDate(event.date)} · ${event.type === 'holiday' ? 'Feriado' : 'Sábado letivo'}</b>
            <small>${esc(event.label)}</small>
          </div>
          <button class="icon-btn deleteEvent" data-id="${event.id}">Excluir</button>
        </div>
      `)
      .join('')
    : '<p class="hint">Nenhum evento cadastrado.</p>';
}

/* Retorna uma lista com todos os dias do mês selecionado. */
function daysIn(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  const totalDays = new Date(year, monthNumber, 0).getDate();

  return Array.from(
    { length: totalDays },
    (_, index) => new Date(year, monthNumber - 1, index + 1)
  );
}

/* Retorna o mês por extenso, em letras maiúsculas. */
function monthText(month) {
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })
    .format(new Date(`${month}-01T00:00:00`))
    .toUpperCase();
}

/* Procura um feriado ou sábado letivo referente à data recebida. */
function eventFor(date) {
  return events.find((event) => event.date === date.toISOString().slice(0, 10));
}

/* Desenha a folha de frequência na prévia. */
function generate() {
  const teacher = teachers.find((item) => item.id === $('#sheetTeacher').value);
  const month = $('#sheetMonth').value;

  if (!teacher || !month) {
    $('#printArea').innerHTML = '<p style="padding:30px">Cadastre e selecione um professor para gerar a folha.</p>';
    return;
  }

  /* Escolhe o modelo por dia ou por aula. */
  const lessons = teacher.lessons?.filter(Boolean) || defaultLessons;
  const isDailySheet = $('#sheetLevel').value === 'ef1';

  const holidays = events.filter(
    (event) => event.type === 'holiday' && event.date.startsWith(month)
  ).length;
  const schoolSaturdays = events.filter(
    (event) => event.type === 'schoolSaturday' && event.date.startsWith(month)
  ).length;

  $('#monthSummary').innerHTML = `
    <b>${monthText(month)}</b><br>
    ${holidays} feriado(s) e ${schoolSaturdays} sábado(s) letivo(s) cadastrado(s).
  `;
  $('#previewNote').textContent = `${teacher.name} · ${monthText(month)}`;

  const columns = isDailySheet
    ? ['DIA', 'ENTRADA', 'SAÍDA', 'RUBRICA', 'OBSERVAÇÃO']
    : ['DIA', ...lessons, 'OBSERVAÇÃO'];

  const rows = daysIn(month)
    .map((date) => {
      const event = eventFor(date);
      const weekday = date.getDay();
      const isSaturday = weekday === 6;
      const isSunday = weekday === 0;
      const isOffDay = (isSaturday && !event) || isSunday || event?.type === 'holiday';

      const note = event?.type === 'holiday'
        ? event.label
        : event?.type === 'schoolSaturday'
          ? 'SÁBADO LETIVO'
          : isSaturday
            ? 'SÁBADO'
            : isSunday
              ? 'DOMINGO'
              : '';

      /*
       * O SVG cria o preenchimento cinza como conteúdo real da célula.
       * Isso faz a cor aparecer no PDF mesmo se o navegador ocultar fundos.
       */
      const lockedFill = `
        <svg class="blocked-fill" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <rect width="100" height="100" fill="#ccc"/>
        </svg>
      `;

      /* Cria as colunas assináveis do dia ou das aulas. */
      const cells = columns
        .slice(1, -1)
        .map(() => `<td class="${isOffDay ? 'not-signable' : ''}">${isOffDay ? lockedFill : ''}</td>`)
        .join('');

      const day = String(date.getDate()).padStart(2, '0');
      const dayCell = isOffDay
        ? `<td class="day not-signable">${lockedFill}<span class="cell-label">${day}</span></td>`
        : `<td class="day">${day}</td>`;
      const noteCell = isOffDay
        ? `<td class="note not-signable">${lockedFill}<span class="cell-label">${esc(note)}</span></td>`
        : `<td class="note">${esc(note)}</td>`;

      return `
        <tr class="${isOffDay ? 'offday ' : ''}${event?.type === 'holiday' ? 'holiday' : ''}">
          ${dayCell}${cells}${noteCell}
        </tr>
      `;
    })
    .join('');

  /* Monta todo o conteúdo da folha A4. */
  $('#printArea').innerHTML = `
    <div class="sheet-header">
      <div class="container-header-logo">
        <img class="header-logo" src="assets/logo-secretaria.png" alt="Logo da Secretaria Estadual de Educação">
      </div>
      <div class="institution">
        <div>GOVERNO DO ESTADO DO RIO GRANDE DO NORTE</div>
        <div>SECRETARIA DE ESTADO DA EDUCAÇÃO, DO ESPORTE E DO LAZER</div>
        <div>3ª DIRETORIA REGIONAL DE EDUCAÇÃO</div>
        <div class="school-name">ESCOLA ESTADUAL EDMUNDO NEVES DO NASCIMENTO</div>
        <div>LAGOA SALGADA/RN</div>
      </div>
      <div class="container-header-logo">
        <img class="header-logo" src="assets/logo-escola.png" alt="Logo da escola">
      </div>
    </div>

    <div class="freq-title">FOLHA DE FREQUÊNCIA: ${monthText(month)}</div>
    <p class="teacher-line">NOME: ${esc(teacher.name)} · MATRÍCULA: ${esc(teacher.reg)}</p>
    <p class="turn-line">TURNO: ${esc($('#sheetShift').value)}</p>

    <table class="attendance">
      <thead>
        <tr>
          ${columns.map((column, index) => `<th class="${index === 0 ? 'day' : ''}">${esc(column)}</th>`).join('')}
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="signatures">
      <br>
      <br>
      <br>
      <p>ASSINATURA DO SERVIDOR (A): <span class="line"></span></p>
    </div>
  `;
}

/* Cria o documento HTML isolado que será aberto ao baixar PDF. */
function printableDocument() {
  const css = [...document.styleSheets]
    .map((styleSheet) => {
      try {
        return [...styleSheet.cssRules].map((rule) => rule.cssText).join('');
      } catch {
        return '';
      }
    })
    .join('');

  /* Mantém os caminhos das logos funcionando na nova aba. */
  const base = location.href.slice(0, location.href.lastIndexOf('/') + 1);

  return `
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8">
        <base href="${base}">
        <title>Folha de Frequência</title>
        <style>${css}</style>
      </head>
      <body class="print-window">${$('#printArea').outerHTML}</body>
    </html>
  `;
}

/* Abre uma folha isolada e, quando solicitado, chama a impressão do navegador. */
function openPrintFile(printAsPdf = false) {
  generate();

  const page = window.open('', '_blank');

  if (!page) {
    alert('O navegador bloqueou a nova aba. Permita pop-ups para este arquivo e tente novamente.');
    return;
  }

  page.document.open();
  page.document.write(printableDocument());
  page.document.close();
  page.focus();

  if (printAsPdf) {
    page.onload = () => page.print();
  }
}

/* Trata os cliques que dependem de elementos criados dinamicamente nas listas. */
document.addEventListener('click', (event) => {
  const tab = event.target.closest('.tab');

  if (tab) {
    document.querySelectorAll('.tab, .tab-content').forEach((element) => {
      element.classList.remove('active');
    });

    tab.classList.add('active');
    $(`#${tab.dataset.tab}`).classList.add('active');
  }

  if (event.target.matches('.deleteTeacher')) {
    teachers = teachers.filter((teacher) => teacher.id !== event.target.dataset.id);
    persist();
    renderTeachers();
    generate();
  }

  if (event.target.matches('.deleteEvent')) {
    events = events.filter((item) => item.id !== event.target.dataset.id);
    persist();
    renderEvents();
    generate();
  }

  if (event.target.matches('.editTeacher')) {
    const teacher = teachers.find((item) => item.id === event.target.dataset.id);

    $('#teacherId').value = teacher.id;
    $('#teacherName').value = teacher.name;
    $('#teacherReg').value = teacher.reg;
    $('#teacherClass').value = teacher.className || '';

    document.querySelector('[data-tab="professores"]').click();
  }
});

/* Valida e salva um professor novo ou editado. */
function saveTeacher() {
  const status = $('#teacherStatus');
  const name = $('#teacherName').value.trim();
  const reg = $('#teacherReg').value.trim();

  status.className = 'status';

  if (!name || !reg) {
    status.textContent = 'Informe o nome e a matrícula antes de salvar.';
    status.classList.add('error');
    return;
  }

  try {
    const id = $('#teacherId').value || makeId();
    const duplicate = teachers.find((teacher) => teacher.reg.trim() === reg && teacher.id !== id);

    /* Impede que dois professores usem a mesma matrícula. */
    if (duplicate) {
      status.textContent = `A matrícula ${reg} já está cadastrada para ${duplicate.name}.`;
      status.classList.add('error');
      return;
    }

    const teacher = {
      id,
      name,
      reg,
      className: $('#teacherClass').value.trim()
    };

    const position = teachers.findIndex((item) => item.id === id);

    if (position >= 0) {
      teachers[position] = teacher;
    } else {
      teachers.push(teacher);
    }

    persist();
    renderTeachers();
    $('#sheetTeacher').value = id;
    generate();

    $('#teacherForm').reset();
    $('#teacherId').value = '';
    status.textContent = `Professor(a) ${name} salvo(a) com sucesso.`;
  } catch (error) {
    console.error(error);
    status.textContent = `Não foi possível salvar: ${error.message || 'erro desconhecido'}.`;
    status.classList.add('error');
  }
}

/* Ações dos formulários e atualizações de prévia. */
$('#saveTeacher').addEventListener('click', saveTeacher);

$('#teacherForm').addEventListener('submit', (event) => {
  event.preventDefault();
  saveTeacher();
});

$('#eventForm').addEventListener('submit', (event) => {
  event.preventDefault();

  const id = $('#eventId').value || makeId();
  const newEvent = {
    id,
    date: $('#eventDate').value,
    type: $('#eventType').value,
    label: $('#eventLabel').value.trim()
  };

  const exists = events.some((item) => item.id === id);
  events = exists
    ? events.map((item) => (item.id === id ? newEvent : item))
    : [...events, newEvent];

  persist();
  event.target.reset();
  $('#eventId').value = '';
  renderEvents();
  generate();
});

/* Recria a prévia quando uma seleção da folha é modificada. */
['sheetTeacher', 'sheetMonth', 'sheetShift', 'sheetLevel'].forEach((id) => {
  $(`#${id}`).addEventListener('change', generate);
});

/* Abre a janela com os campos de instituição preenchidos. */
$('#btnConfig').onclick = () => {
  ['org', 'school', 'city', 'manager'].forEach((key) => {
    $(`#${key}`).value = institution[key] || '';
  });

  $('#configDialog').showModal();
};

/* Salva os dados institucionais digitados na janela. */
$('#configForm').addEventListener('submit', () => {
  institution = Object.fromEntries(
    ['org', 'school', 'city', 'manager'].map((key) => [key, $(`#${key}`).value.trim()])
  );

  persist();
  generate();
});

/* Gera um arquivo JSON com todos os dados do sistema. */
$('#exportBackup').onclick = () => {
  const backup = {
    app: 'Folha de Frequência Escolar',
    version: 1,
    exportedAt: new Date().toISOString(),
    teachers,
    events,
    institution
  };
  const date = new Date().toISOString().slice(0, 10);

  downloadFile(
    `backup-folha-frequencia-${date}.json`,
    JSON.stringify(backup, null, 2),
    'application/json'
  );

  $('#backupStatus').className = 'status';
  $('#backupStatus').textContent = 'Backup baixado com sucesso.';
};

/* Lê e restaura um arquivo JSON de backup. */
$('#importBackup').addEventListener('change', (event) => {
  const file = event.target.files[0];

  if (!file) {
    return;
  }

  const status = $('#backupStatus');
  status.className = 'status';

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);

      if (!data || !Array.isArray(data.teachers) || !Array.isArray(data.events)) {
        throw new Error('arquivo inválido');
      }

      /* A confirmação evita substituir os dados sem querer. */
      if (!confirm('A importação substituirá os dados atuais deste navegador. Deseja continuar?')) {
        return;
      }

      teachers = data.teachers.filter((teacher) => teacher && teacher.name && teacher.reg);
      events = data.events.filter((item) => item && item.date && item.type && item.label);
      institution = data.institution && typeof data.institution === 'object'
        ? data.institution
        : institution;

      persist();
      renderTeachers();
      renderEvents();
      generate();

      status.textContent = `Backup importado: ${teachers.length} professor(es) e ${events.length} evento(s).`;
    } catch (error) {
      status.className = 'status error';
      status.textContent = 'Não foi possível importar: selecione um backup JSON válido.';
    } finally {
      /* Permite escolher novamente o mesmo arquivo de backup, se necessário. */
      event.target.value = '';
    }
  };

  reader.onerror = () => {
    status.className = 'status error';
    status.textContent = 'Não foi possível ler o arquivo selecionado.';
  };

  reader.readAsText(file);
});

/* Botões de atualização, impressão normal e salvamento em PDF. */
$('#generate').onclick = generate;
$('#generatePrint').onclick = () => {
  generate();
  window.print();
};
$('#downloadPdf').onclick = () => openPrintFile(true);

/* Renderização inicial ao abrir o sistema. */
renderTeachers();
renderEvents();
generate();
