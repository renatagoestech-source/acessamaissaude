const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const js = fs.readFileSync('script.js', 'utf8');
const start = js.indexOf('function normalizarCpf(');
const end = js.indexOf('function toast(', start);
assert(start >= 0 && end > start, 'Helpers de CPF devem permanecer definidos antes de toast().');

const context = {};
vm.runInNewContext(js.slice(start, end), context);
assert.equal(context.normalizarCpf('529.982.247-25'), '52998224725');
assert.equal(context.validarCpf('529.982.247-25'), true);
assert.equal(context.validarCpf('529.982.247-24'), false);
assert.equal(context.validarCpf('111.111.111-11'), false);
assert.equal(context.validarCpf('123'), false);
assert.equal(context.formatarCpf('52998224725'), '529.982.247-25');
assert.equal(context.formatarCpf('123'), '123');

const html = fs.readFileSync('index.php', 'utf8');
const apiSource = fs.readFileSync('api.php', 'utf8');
assert.match(html, /id="adminChangePasswordButton"[\s\S]*id="adminCurrentPassword"/, 'O painel deve oferecer troca de senha ao desenvolvedor.');
assert.match(js, /function alterarSenhaDesenvolvedor\(/, 'O formulário deve validar e enviar a troca de senha.');
assert.match(apiSource, /case 'admin_change_password'/, 'A API deve expor a ação de troca de senha protegida.');
assert.match(apiSource, /password_verify\(\$currentPassword, \$currentHash\)/, 'A API deve exigir e verificar a senha atual.');
assert.match(apiSource, /password_hash\(\$newPassword, PASSWORD_DEFAULT\)/, 'A API deve armazenar somente o hash da nova senha.');
const clinicalWriteActions = ['professional_add_patient_event', 'professional_patient_upload_document', 'professional_clinical_save', 'professional_clinical_finalize', 'professional_clinical_cancel_prescription', 'professional_clinical_printed'];
for (const action of clinicalWriteActions) {
  assert.match(js, new RegExp(`"${action}"`), `O frontend deve enviar CSRF para ${action}.`);
  assert.match(apiSource, new RegExp(`'${action}'`), `O backend deve proteger ${action} com CSRF.`);
}
assert.match(html, /id="secAdminEstado"[\s\S]*id="secAdminCidade"/, 'O desenvolvedor deve definir UF e cidade ao criar uma Secretaria.');
assert.match(js, /function carregarMunicipiosSecretaria\(/, 'O seletor de cidade deve oferecer municípios ao escolher a UF.');
assert.match(apiSource, /INSERT INTO administradores \(usuario,senha_hash,tipo,ubs_id,cidade,estado\)/, 'A localização escolhida deve ser salva na conta da Secretaria.');
assert.match(apiSource, /SELECT cidade, estado FROM administradores WHERE id=\? AND tipo='secretaria'/, 'A API deve obter a localização da própria Secretaria autenticada.');
assert.match(apiSource, /UPDATE administradores SET cidade=\?,estado=\? WHERE id=\? AND tipo='secretaria'/, 'Contas antigas recebem localização ao criarem a primeira UBS.');
const definitions = new Set([
  ...Array.from(js.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g), match => match[1]),
  ...Array.from(js.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\(?[^=]*=>)/g), match => match[1]),
  ...Array.from(js.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=/g), match => match[1])
]);
const ignore = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'setTimeout', 'setInterval',
  'alert', 'prompt', 'confirm', 'JSON', 'Number', 'String', 'Math', 'Date',
  'URL', 'URLSearchParams', 'encodeURIComponent', 'decodeURIComponent',
  'console', 'fetch', 'print', 'assign'
]);
const missing = new Set();
for (const match of html.matchAll(/on(?:click|change|input|blur|submit)\s*=\s*"([^"]+)"/gi)) {
  for (const call of match[1].matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) {
    if (!definitions.has(call[1]) && !ignore.has(call[1])) missing.add(call[1]);
  }
}
assert.deepEqual([...missing], [], `Handlers HTML sem função JavaScript: ${[...missing].join(', ')}`);
assert.doesNotMatch(html, /class="nav-item" onclick="mostrarUBSMenu\(\)"/, 'A aba UBS não deve aparecer na navegação lateral do paciente.');
assert.match(html, /class="nav-item" onclick="iniciarAgendamento\(\)"/, 'O acesso para agendar consulta deve continuar disponível.');
assert.match(html, /id="databaseSetupRetryButton"[^>]*onclick="tentarRecarregarPortal\(\)"/, 'A tela de falha de bootstrap deve permitir uma nova tentativa.');
assert.doesNotMatch(js, /O sistema não conseguiu acessar o banco de dados\. Instale ou verifique o MySQL/, 'A falha de qualquer chamada inicial não deve ser rotulada falsamente como falha do MySQL.');

console.log('CPF helpers e handlers HTML: OK');

function testClinicPublicLink() {
  const linkStart = js.indexOf('function atualizarLinkPublicoClinica(slug)');
  const linkEnd = js.indexOf('\nasync function copiarLinkPublicoClinica()', linkStart);
  assert(linkStart >= 0 && linkEnd > linkStart, 'O construtor do link público deve continuar disponível.');

  const publicLink = { href: '#', textContent: '', dataset: {} };
  const previewLink = {
    href: '#',
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; }
  };
  const copyButton = { disabled: true };
  const context = {
    URL,
    location: { origin: 'https://clinic.example' },
    appPath: path => path,
    $: id => ({
      profPublicLink: publicLink,
      profPublicLinkOpen: previewLink,
      copyPublicClinicLinkButton: copyButton
    })[id] || null
  };
  vm.runInNewContext(js.slice(linkStart, linkEnd), context);
  context.atualizarLinkPublicoClinica('clinica-teste');

  const generated = new URL(publicLink.href);
  assert.equal(generated.origin, 'https://clinic.example');
  assert.equal(generated.pathname, '/', 'O link usa a rota raiz pública compartilhada com os e-mails da clínica.');
  assert.equal(generated.searchParams.get('clinica'), 'clinica-teste');
  assert.equal(previewLink.href, publicLink.href);
  assert.equal(copyButton.disabled, false);
}

testClinicPublicLink();
assert(apiSource.includes('function ensure_professional_public_slug('), 'Contas antigas sem slug devem receber um identificador público seguro.');
assert(apiSource.includes("$generated=slug_publico($pdo,'profissional-'.$id);"));
assert(apiSource.includes("if($existing!==''){$professional['slug']=$existing;return $professional;}"), 'Slugs públicos existentes devem ser preservados.');
assert(apiSource.includes("'slug'=>$p['slug']"), 'O backend deve incluir o slug na resposta de cadastro/login.');
assert(apiSource.includes('$p=ensure_professional_public_slug($pdo,$p);'));
assert(apiSource.includes('$professional=ensure_professional_public_slug($pdo,$professional);'));
assert(js.includes('professionalSession=d.professional;atualizarLinkPublicoClinica(d.professional?.slug);'), 'Login e cadastro devem preencher o link logo após autenticar.');
assert.match(html, /if \(\$appPortal === 'clinica'\)[\s\S]*http_build_query\(\$_GET/, 'O redirecionamento da rota clínica deve preservar o slug.');
const css = fs.readFileSync('style.css', 'utf8');
assert.match(css, /#professionalCalendar \.calendar-cell/);
assert.match(css, /#profAgenda \.calendar-toolbar/);
assert.match(css, /@media\(max-width:520px\).*#professionalCalendar/);
console.log('Link público da clínica e escopo do calendário: OK');

function testClinicScheduleOverview() {
  const scheduleStart = js.indexOf('const diasAgendaProfissional=');
  const scheduleEnd = js.indexOf('\nasync function salvarPerfilProfissional()', scheduleStart);
  assert(scheduleStart >= 0 && scheduleEnd > scheduleStart, 'O editor de expediente deve carregar e salvar sua grade semanal.');
  const profileStart = js.indexOf('async function carregarPerfilProfissional()');
  const profileEnd = js.indexOf('\nconst diasAgendaProfissional=', profileStart);
  const profileSource = js.slice(profileStart, profileEnd);
  assert(profileSource.indexOf('void carregarAgendaSemanal()') >= 0 && profileSource.indexOf('void carregarAgendaSemanal()') < profileSource.indexOf("api('professional_me')"), 'A grade deve começar a carregar antes do perfil, para um erro no perfil não deixá-la presa no carregamento.');

  const summary = { textContent: '', classList: { toggle() {} } };
  const box = { innerHTML: '', querySelector() { return null; }, querySelectorAll() { return []; } };
  const context = {
    $: id => id === 'professionalScheduleEditor' ? box : id === 'professionalScheduleStatus' ? summary : null,
    escapeAttr: value => String(value),
    escapeHTML: value => String(value)
  };
  vm.runInNewContext(js.slice(scheduleStart, scheduleEnd), context);
  const rows = [
    { dia: 0, ativo: 't', inicio: '08:00', fim: '17:00', duracao: 30, pausainicio: '12:00', pausafim: '13:00' },
    { dia: 1, ativo: false, inicio: '09:00', fim: '17:00', duracao: 30, pausaInicio: '', pausaFim: '' }
  ];
  const normalizedPause = context.normalizarAgendaSemanal(rows)[0];
  assert.equal(normalizedPause.pausaInicio, '12:00', 'Alias PostgreSQL minúsculo deve restaurar o início da pausa ao editar.');
  assert.equal(normalizedPause.pausaFim, '13:00', 'Alias PostgreSQL minúsculo deve restaurar o fim da pausa ao editar.');
  context.desenharAgendaSemanal(rows);
  assert.equal(context.agendaAtivo('t'), true, 'O valor booleano PostgreSQL t deve significar dia ativo.');
  assert.equal(context.agendaAtivo('false'), false);
  assert.match(box.innerHTML, /schedule-tab-hours/);
  assert.match(box.innerHTML, /08:00–17:00/);
  assert.match(box.innerHTML, /value="12:00"/);
  assert.match(box.innerHTML, /value="13:00"/);
  assert.match(box.innerHTML, /Fechado/);
  assert.equal(typeof box.oninput, 'function', 'Alterar horários deve atualizar o resumo sem recarregar a tela.');
}

testClinicScheduleOverview();
assert.match(html, /hash_file\('sha256'/, 'Os assets devem usar fingerprints de conteúdo para invalidar cache após mudanças.');
assert.match(html, /duração da consulta e pausa opcional[\s\S]*Salvar expediente e pausas semanais/);
assert.match(css, /\.schedule-tab-hours/);
console.log('Editor semanal e cache de assets da clínica: OK');

async function testScheduleLoadingStates() {
  const start = js.indexOf('const diasAgendaProfissional=');
  const end = js.indexOf('\nasync function salvarPerfilProfissional()', start);
  function createContext(api) {
    const box = { innerHTML: '', querySelector() { return null; }, querySelectorAll() { return []; } };
    const summary = { textContent: 'Carregando expediente semanal…', classList: { toggle() {} } };
    let timeoutMs = 0;
    let toastMessage = '';
    const context = {
      $: id => id === 'professionalScheduleEditor' ? box : id === 'professionalScheduleStatus' ? summary : null,
      api,
      AbortController,
      setTimeout(_callback, ms) { timeoutMs = ms; return 1; },
      clearTimeout() {},
      toast: message => { toastMessage = message; },
      escapeAttr: value => String(value),
      escapeHTML: value => String(value)
    };
    vm.runInNewContext(js.slice(start, end), context);
    return { context, box, summary, get timeoutMs() { return timeoutMs; }, get toastMessage() { return toastMessage; } };
  }

  const success = createContext(async action => {
    assert.equal(action, 'professional_schedule');
    return { schedule: [] };
  });
  await success.context.carregarAgendaSemanal();
  assert.equal(success.timeoutMs, 15000, 'A consulta deve ter limite para não manter o campo carregando indefinidamente.');
  assert.match(success.box.innerHTML, /scheduleTab6/, 'Mesmo uma grade vazia deve renderizar os sete dias para permitir configurar um expediente.');
  assert.match(success.box.innerHTML, /data-schedule-active="0"/);
  assert.doesNotMatch(success.box.innerHTML, /Tentar novamente/);
  assert.doesNotMatch(success.summary.textContent, /Carregando expediente/);

  const failure = createContext(async () => { throw new Error('Sessão profissional expirada.'); });
  await failure.context.carregarAgendaSemanal();
  assert.match(failure.box.innerHTML, /Tentar novamente/, 'Falha de carga deve oferecer nova tentativa, não deixar o placeholder.');
  assert.match(failure.summary.textContent, /Sessão profissional expirada/);
  assert.match(failure.toastMessage, /Sessão profissional expirada/);
  console.log('Carregamento independente do expediente, estado vazio e retry: OK');
}

async function testPatientCampaigns() {
  const start = js.indexOf('async function mostrarAvisos(');
  const end = js.indexOf('async function verificarNotificacoes()', start);
  assert(start >= 0 && end > start, 'A área de campanhas deve atualizar os dados do servidor ao abrir.');

  const container = { innerHTML: '' };
  const visibleSections = [];
  let requestedAction = '';
  const context = {
    STORAGE_PATIENT: 'patient',
    STORAGE_LAST_UBS: 'last-ubs',
    sessionStorage: {
      getItem(key) {
        return key === 'patient' ? JSON.stringify({ ubsId: 42 }) : null;
      }
    },
    $: id => id === 'listaAvisos' ? container : null,
    api: async action => {
      requestedAction = action;
      return { ubs: [
        { id: '42', nome: 'UBS Central', horario: '07:00 às 18:00', campanhas: ['Vacinação <2026>'] },
        { id: '43', nome: 'Outra UBS', horario: '08:00 às 17:00', campanhas: ['Não deve aparecer'] }
      ] };
    },
    mostrarApenas: section => visibleSections.push(section),
    escapeHTML: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
  };

  vm.runInNewContext(js.slice(start, end), context);
  await context.mostrarAvisos();
  assert.equal(requestedAction, 'get_ubs');
  assert.deepEqual(visibleSections, ['avisosSection']);
  assert.match(container.innerHTML, /CAMPANHA \/ EVENTO/);
  assert.match(container.innerHTML, /Vacinação &lt;2026&gt;/);
  assert.match(container.innerHTML, /UBS Central/);
  assert.doesNotMatch(container.innerHTML, /Não deve aparecer/);
  console.log('Campanhas e eventos atualizados para a UBS do paciente: OK');
}

async function testStartupRetryAndErrorMessage() {
  const retryStart = js.indexOf('async function apiWithTransientRetry(');
  const retryEnd = js.indexOf('\nasync function carregarDados()', retryStart);
  assert(retryStart >= 0 && retryEnd > retryStart, 'O carregamento inicial deve ter uma rotina limitada de repetição.');
  let calls = 0;
  const context = {
    api: async action => {
      assert.equal(action, 'get_app_config');
      calls++;
      if (calls === 1) {
        const error = new Error('Falha temporária');
        error.data = { httpStatus: 503 };
        throw error;
      }
      return { success: true };
    },
    setTimeout(callback) { callback(); return 1; }
  };
  vm.runInNewContext(js.slice(retryStart, retryEnd), context);
  assert.equal((await context.apiWithTransientRetry('get_app_config')).success, true);
  assert.equal(calls, 2, 'Erro transitório de rede/servidor deve ganhar exatamente uma nova tentativa.');

  calls = 0;
  context.api = async () => {
    calls++;
    const error = new Error('Sessão profissional expirada. Faça login novamente.');
    error.data = { httpStatus: 401 };
    throw error;
  };
  let authMessage = '';
  try { await context.apiWithTransientRetry('get_app_config'); }
  catch (error) { authMessage = error.message; }
  assert.equal(calls, 1, 'Erros 4xx não devem ser repetidos como se fossem falhas temporárias.');
  assert.equal(authMessage, 'Sessão profissional expirada. Faça login novamente.');

  const start = js.indexOf('async function carregarDados()');
  const end = js.indexOf('\nasync function carregarConsultasPaciente', start);
  const setupMessage = { textContent: '' };
  const startup = {
    apiWithTransientRetry: async () => { throw new Error('Falha de conexão da API'); },
    $: id => id === 'databaseSetupMessage' ? setupMessage : null,
    renderUBS() {},
    preencherSelectUBSPaciente() {},
    databaseReady: true,
    ubsList: [],
    appointments: []
  };
  vm.runInNewContext(js.slice(start, end), startup);
  await startup.carregarDados();
  assert.equal(setupMessage.textContent, 'Falha de conexão da API', 'A interface deve exibir a causa real em vez da instrução MySQL genérica.');
  console.log('Retry do bootstrap e mensagem de erro precisa: OK');
}

async function testProfessionalSessionRestoration() {
  const start = js.indexOf('async function restaurarSessaoProfissional()');
  const end = js.indexOf('\nfunction abrirLoginProfissional()', start);
  assert(start >= 0 && end > start, 'O portal deve consultar a sessão profissional persistida ao reabrir.');
  let requestedAction = '';
  let publicSlug = '';
  const restored = {
    professionalSession: null,
    apiWithTransientRetry: async action => {
      requestedAction = action;
      return { professional: { id: 27, nome: 'Clínica de teste', slug: 'clinica-teste' } };
    },
    atualizarLinkPublicoClinica: slug => { publicSlug = slug; },
    toast() {}
  };
  vm.runInNewContext(js.slice(start, end), restored);
  assert.equal(await restored.restaurarSessaoProfissional(), true);
  assert.equal(requestedAction, 'professional_me');
  assert.equal(restored.professionalSession.id, 27, 'A resposta da sessão deve repor o estado profissional no frontend.');
  assert.equal(publicSlug, 'clinica-teste');

  let toastShown = false;
  const unauthenticated = {
    professionalSession: null,
    apiWithTransientRetry: async () => {
      const error = new Error('Sessão profissional expirada. Faça login novamente.');
      error.data = { httpStatus: 401 };
      throw error;
    },
    atualizarLinkPublicoClinica() {},
    toast() { toastShown = true; }
  };
  vm.runInNewContext(js.slice(start, end), unauthenticated);
  assert.equal(await unauthenticated.restaurarSessaoProfissional(), false);
  assert.equal(toastShown, false, 'Sessão ausente deve abrir o login normalmente, sem alerta falso de erro.');

  const bootStart = js.indexOf('document.addEventListener("DOMContentLoaded", async function ()');
  const clinicStart = js.indexOf('} else if (databaseReady && portal === "clinica") {', bootStart);
  const patientStart = js.indexOf('} else if (pacienteSalvo && databaseReady)', clinicStart);
  assert(clinicStart >= 0 && patientStart > clinicStart, 'A rota clínica deve manter seu ramo separado do cadastro do paciente.');
  assert.match(js.slice(clinicStart, patientStart), /await restaurarSessaoProfissional\(\)/, 'A restauração deve acontecer ao abrir a rota clínica.');
  assert.match(js.slice(clinicStart, patientStart), /await abrirPortalProfissional\("dashboard"\)/, 'Uma sessão válida deve abrir o portal em vez do formulário de login.');
  console.log('Restauração automática da sessão clínica após reabrir: OK');
}


function testPatientUBSLocationFilter() {
  const filterStart = js.indexOf('function filtrarUBSPorLocalizacao(');
  const filterEnd = js.indexOf('\nfunction preencherSelectUBSPaciente()', filterStart);
  assert(filterStart >= 0 && filterEnd > filterStart, 'O filtro de UBS por cidade/UF deve estar definido.');
  const context = {};
  vm.runInNewContext(js.slice(filterStart, filterEnd), context);
  const units = [
    { id: '1', cidade: 'São João', estado: 'PE' },
    { id: '2', cidade: 'são joão', estado: 'PE' },
    { id: '3', cidade: 'Recife', estado: 'PE' },
    { id: '4', cidade: 'São João', estado: 'BA' },
    { id: '5', cidade: '', estado: '' }
  ];
  const found = context.filtrarUBSPorLocalizacao(units, 'PE', 'São João');
  assert.deepEqual(Array.from(found, unit => unit.id), ['1', '2'], 'A UBS deve corresponder exatamente à cidade selecionada e à UF, sem diferença por maiúsculas/minúsculas.');
  console.log('Filtro de UBS por cidade e UF: OK');
}
testPatientUBSLocationFilter();

async function runAsyncTests() {
  await testScheduleLoadingStates();
  await testStartupRetryAndErrorMessage();
  await testProfessionalSessionRestoration();
  await testPatientCampaigns();
}

runAsyncTests().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

function testSmartProfessionalAgenda() {
  const start = js.indexOf("let agendaVista='mes';");
  const end = js.indexOf('\nasync function confirmarSolicitacaoClinica', start);
  assert(start >= 0 && end > start, 'Os helpers da agenda profissional devem permanecer agrupados e disponíveis para testes sem browser.');
  const agendaSource = js.slice(start, end);
  const helperStart = agendaSource.indexOf('function dataAgendaISO(');
  const helperEnd = agendaSource.indexOf('\nfunction definirVistaAgenda', helperStart);
  const activeStart = agendaSource.indexOf('function agendaAtivo(');
  const activeEnd = agendaSource.indexOf('\nfunction editarTipoAgenda', activeStart);
  const context = {};
  vm.runInNewContext(agendaSource.slice(helperStart, helperEnd) + '\n' + agendaSource.slice(activeStart, activeEnd), context);
  assert.equal(context.dataAgendaISO(new Date(2026, 0, 9)), '2026-01-09');
  assert.equal(context.indiceDiaAgenda('2026-12-07'), 0, 'Segunda-feira deve corresponder ao índice 0 usado pela API.');
  assert.equal(context.indiceDiaAgenda('2026-12-13'), 6, 'Domingo deve corresponder ao índice 6 usado pela API.');
  for (const value of [true, 1, '1', 't', 'true']) assert.equal(context.agendaAtivo(value), true);
  for (const value of [false, 0, '0', 'false', null]) assert.equal(context.agendaAtivo(value), false);
  for (const view of ['dia', 'semana', 'mes']) assert.match(html, new RegExp(`definirVistaAgenda\\('${view}'\\)`));
  assert.match(agendaSource, /professional_agenda_types/);
  assert.match(agendaSource, /professional_save_agenda_type/);
  assert.match(agendaSource, /professional_agenda_blocks/);
  assert.match(agendaSource, /professional_save_agenda_block/);
  assert.match(agendaSource, /professional_delete_agenda_block/);
  assert.match(agendaSource, /professional_waitlist_offers/);
  assert.match(agendaSource, /public_waitlist_offer/);
  assert.match(agendaSource, /soltarConsultaAgenda/);
  assert.match(agendaSource, /abrirReagendamentoAcessivel/);
  assert.match(agendaSource, /professional_update_appointment/);
  assert.match(js, /tipo_atendimento_id/);
  assert.match(js, /recorrencia_frequencia/);
  assert.match(html, /data-agenda-view="dia"[\s\S]*data-agenda-view="semana"[\s\S]*data-agenda-view="mes"/);
  assert.match(html, /id="publicWaitlistOfferSection"/);
  assert.match(html, /id="profAgendaRecurring"/);
  assert.doesNotMatch(html, /<option value="mensal">/, 'A interface não deve oferecer recorrência mensal enquanto o esquema só suporta diária/semanal.');
  assert.match(agendaSource, /professional_waitlist_offer_link/);
  assert.match(js, /function criarLinkPartilhaOferta\(/);
  const promotionStart = apiSource.indexOf('function promote_professional_waitlist(');
  const promotionEnd = apiSource.indexOf('function professional_waitlist(', promotionStart);
  assert(promotionStart >= 0 && promotionEnd > promotionStart, 'A promoção automática deve ter uma rotina identificável para teste.');
  const promotionSource = apiSource.slice(promotionStart, promotionEnd);
  assert.match(promotionSource, /INSERT INTO ofertas_vaga_profissionais/);
  assert.doesNotMatch(promotionSource, /INSERT INTO consultas_profissionais/, 'Cancelamento deve criar oferta e aguardar o aceite, sem agendar diretamente.');
  assert.match(apiSource, /hash\('sha256', \$token\)/, 'O token bruto da oferta não deve ser persistido.');
  assert.match(js, /24h e 2h: agendamento pendente, não entregue/);
  console.log('Agenda profissional: vistas, disponibilidade, ações acessíveis e ofertas públicas: OK');
}

testSmartProfessionalAgenda();

function testPublicClinicAppointmentTypesAndWaitlist() {
  assert.match(apiSource, /tipos_atendimento_profissionais WHERE profissional_id=\? AND ativo=1 ORDER BY nome/,
    'A resposta pública da clínica deve disponibilizar tipos ativos de atendimento.');
  assert.match(apiSource, /INSERT INTO consultas_profissionais \(id,profissional_id,paciente_id,data_consulta,horario,duracao_minutos,assunto,valor,status,confirmada_em,tipo_atendimento_id,manage_token_hash\)/,
    'A marcação pública deve persistir o tipo de atendimento selecionado.');
  assert.match(apiSource, /INSERT IGNORE INTO lista_espera_profissionais \(paciente_id,profissional_id,data_consulta,tipo_atendimento_id\)/,
    'A lista de espera deve reter o tipo solicitado.');
  assert.match(apiSource, /Se surgir uma vaga compatível, a clínica poderá oferecê-la para aceite/,
    'A mensagem da lista de espera não deve prometer agendamento automático.');
  assert.match(apiSource, /professional_slots\(\$pdo,\(int\)\$a\['profissional_id'\],\$date,\(string\)\$a\['id'\],\(int\)\$a\['duracao_minutos'\]\)/,
    'O reagendamento pelo paciente deve verificar a disponibilidade na duração originalmente marcada.');
  assert.match(apiSource, /professional_slots\(\$pdo,\(int\)\$s\['id'\],\$date,\$id,\$duration\)/,
    'O reagendamento pelo profissional deve preservar a duração original.');
  assert.match(apiSource, /c\.duracao_minutos AS duracaoMinutos,c\.tipo_atendimento_id AS tipoAtendimentoId,c\.serie_id AS serieId,c\.numero_serie AS numeroSerie/,
    'A agenda profissional deve receber duração, tipo e metadados de recorrência.');
  assert.match(html, /id="publicPatientType"/);
  assert.match(html, /id="publicWaitlistButton"/);
  assert.match(js, /tipo_atendimento_id:Number\(\$\('publicPatientType'\)\?\.value\)\|\|null/,
    'O formulário público envia o tipo tanto para marcação como para espera.');
  assert.match(js, /if\(waitButton\)waitButton\.classList\.toggle\('hidden',slots\.length>0\)/,
    'O acesso à lista de espera aparece quando não há slots livres para a data/tipo.');
  const offerBranch = js.indexOf('const waitlistOfferToken = urlParams.get("oferta_vaga")');
  const loginBranch = js.indexOf('} else if (databaseReady && portal === "clinica") {', offerBranch);
  assert(offerBranch >= 0 && loginBranch > offerBranch, 'O link de oferta deve abrir antes do fluxo de login profissional.');
  assert.match(js, /duracao_minutos:window\.publicClinicAppointmentDuration\|\|''/,
    'O carregamento de slots para remarcação deve usar a duração original.');
  console.log('Clínica pública: tipo, duração, lista de espera e links de oferta: OK');
}

testPublicClinicAppointmentTypesAndWaitlist();

function testAgendaVisibleRangeFiltering() {
  const start = js.indexOf("let agendaVista='mes';");
  const end = js.indexOf('\nasync function confirmarSolicitacaoClinica', start);
  assert(start >= 0 && end > start, 'Os helpers do intervalo visível da agenda devem estar agrupados.');
  const agendaCode = js.slice(start, end);
  assert.match(agendaCode, /function filtrarConsultasVistaAgenda\(list\)/,
    'A lista deve filtrar pelo intervalo que o calendário apresenta.');
  assert.match(agendaCode, /function definirVistaAgenda\(view\)[\s\S]*renderCalendarioProfissional\(window\.professionalAppointments\|\|\[\]\);renderAppointmentsProfissional\(window\.professionalAppointments\|\|\[\]\);/,
    'Mudar a vista deve actualizar o calendário e a lista de consultas.');
  const context = {};
  vm.runInNewContext(`${agendaCode}\nlet agendaMesAtual=new Date(2026,11,9);let agendaDiaAtual=null;agendaVista='semana';globalThis.weekRows=filtrarConsultasVistaAgenda([{data:'2026-12-07'},{data:'2026-12-14'},{data:'2026-12-15'}]);agendaDiaAtual='2026-12-14';globalThis.weekWithSelectedDay=filtrarConsultasVistaAgenda([{data:'2026-12-07'},{data:'2026-12-14'},{data:'2026-12-15'}]);agendaVista='mes';globalThis.monthRows=filtrarConsultasVistaAgenda([{data:'2026-12-07'},{data:'2026-12-14'},{data:'2026-12-15'}]);globalThis.monthWithSelectedDay=filtrarConsultasVistaAgenda([{data:'2026-12-07'},{data:'2026-12-14'},{data:'2026-12-15'}]);agendaVista='dia';globalThis.dayRows=filtrarConsultasVistaAgenda([{data:'2026-12-14'},{data:'2026-12-15'}]);`, context);
  assert.deepEqual(Array.from(context.weekRows, row => row.data), ['2026-12-07'],
    'A vista semanal não deve listar consultas de semanas seguintes.');
  assert.deepEqual(Array.from(context.monthRows, row => row.data), ['2026-12-07','2026-12-14','2026-12-15'],
    'A vista mensal deve incluir apenas consultas do mês apresentado.');
  assert.deepEqual(Array.from(context.weekWithSelectedDay, row => row.data), ['2026-12-07'],
    'A vista semanal deve usar o intervalo visível mesmo com um dia previamente selecionado.');
  assert.deepEqual(Array.from(context.monthWithSelectedDay, row => row.data), ['2026-12-07','2026-12-14','2026-12-15'],
    'A vista mensal deve usar o mês visível mesmo com um dia previamente selecionado.');
  assert.deepEqual(Array.from(context.dayRows, row => row.data), ['2026-12-14'],
    'A data selecionada deve restringir a lista ao respetivo dia.');
  console.log('Filtro das consultas pelo intervalo diário, semanal e mensal: OK');
}

testAgendaVisibleRangeFiltering();


function testPatientManagementFeature() {
  assert.match(html, /id="profPatientSearch"/, 'A área de pacientes deve disponibilizar pesquisa dedicada.');
  assert.match(js, /Dados pessoais e contactos[\s\S]*Documentos e anexos[\s\S]*Observações administrativas/,
    'A ficha deve expor as secções pedidas pelo utilizador.');
  assert.match(js, /Consultas futuras[\s\S]*Histórico de consultas[\s\S]*Histórico de pagamentos[\s\S]*Termos de consentimento[\s\S]*Registo de comunicações/,
    'As secções pedidas devem estar disponíveis em separadores identificáveis.');
  assert.match(js, /function normalizarTextoPesquisaPaciente\(value\)/);
  assert.match(js, /function filtrarPacientesProfissional\(\)/);
  assert.match(js, /professional_patient_history/);
  assert.match(js, /professional_patient_events/);
  assert.match(js, /professional_patient_documents/);
  assert.match(js, /envio\/entrega não confirmado/,
    'O histórico não pode declarar que uma mensagem WhatsApp foi entregue ao registar apenas a abertura do link.');
  assert.match(apiSource, /assert_prof_patient\(\$pdo,\(int\)\$s\['id'\],\$pid\)/,
    'Leituras da ficha devem verificar o vínculo paciente-profissional.');
  assert.match(apiSource, /f\.profissional_id=\? AND f\.paciente_id=\?/,
    'Pagamentos devem ser sempre limitados ao profissional e paciente.');
  assert.match(apiSource, /patient_storage_request\('GET'/,
    'O download deve passar pelo servidor e armazenamento privado, não por URL pública.');
  assert.match(apiSource, /patientWriteActions = \['professional_add_patient_event', 'professional_patient_upload_document'\]/,
    'Escritas novas da ficha devem exigir CSRF além da sessão profissional.');
  assert.match(apiSource, /file_size.*3 MB|até 3 MB/);
  const start = js.indexOf('function normalizarTextoPesquisaPaciente(');
  const end = js.indexOf('\nfunction filtrarPacientesProfissional', start);
  const context = {};
  vm.runInNewContext(js.slice(start, end), context);
  assert.equal(context.normalizarTextoPesquisaPaciente('  João ÁLVARES  '), 'joao alvares');
  const migration = fs.readFileSync('migrations/20261211_ficha_pacientes.sql', 'utf8');
  assert.match(migration, /public = false/,
    'O bucket de documentos deve ser privado.');
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/,
    'Tabelas novas devem ter RLS habilitado e nenhuma política pública.');
  console.log('Ficha de pacientes: pesquisa, secções, isolamento e anexos privados: OK');
}

testPatientManagementFeature();

function testClinicalFrontendContract() {
  assert.match(js, /\['anamnese','Anamnese'\]/);
  assert.match(js, /\['receituarios','Receituários'\]/);
  assert.match(html, /id="profSetRodapeDocumento"/);
  for (const action of ['professional_clinical_records','professional_clinical_save','professional_clinical_finalize','professional_clinical_cancel_prescription','professional_clinical_printed']) assert.ok(js.includes(action), `Frontend precisa usar ${action}`);
  assert.match(js, /let patientClinical =/);
  assert.match(js, /let clinicalEdit =/);
  assert.match(js, /const id=a\.consultaId\?\?a\.id\?\?''/);
  assert.match(js, /function normalizeClinicalRecord\(/);
  assert.match(js, /function clinicalDocumentHtml\(/);
  assert.match(js, /const body=\{patient_id:Number\(p\.id\),tipo:type,/, 'O payload clínico deve usar o parâmetro type; uma referência nua a tipo interrompe o clique sem enviar a requisição.');
  assert.match(js, /escapeHTML\(p\.nome/);
  assert.match(js, /escapeHTML\(i\.medicamento/);
  assert.match(js, /rodape_documento:/);
  assert.match(js, /patientClinical\.error/);
  assert.match(js, /Anamnese[\s\S]*Receituários/);
  assert.match(js, /patientProfileRequestToken=0/);
  assert.match(js, /requestToken!==patientProfileRequestToken/);
  assert.match(js, /function confirmDiscardClinicalEditors\(/);
  for (const helper of ['professional_clinical_records','clinical_normalize_content','clinical_check_consulta','clinical_brand']) {
    assert.match(apiSource, new RegExp(`function ${helper}\\(`), `O backend deve definir ${helper}, usada pelo fluxo clínico.`);
  }
  assert.match(apiSource, /'anamneses'=>\$anamneses,'receituarios'=>\$receituarios,'marca'=>clinical_brand/, 'A leitura clínica deve devolver as duas listas e os dados de marca esperados pelo frontend.');
  assert.match(apiSource, /function clinical_audit\([\s\S]*INSERT INTO auditoria/);
  assert.match(apiSource, /if\(\$status!=='finalizado'\)/, 'A API não deve permitir imprimir um documento já substituído por retificação.');
  const historyStart = js.indexOf('function clinicalStatus(');
  const historyEnd = js.indexOf('function clinicalMarkup(', historyStart);
  const historyContext = {
    patientClinical: { anamneses: [{ id: 11, status: 'retificada', criadoEm: '2026-12-01', conteudo: { queixa_principal: 'Versão superada' } }], receituarios: [] },
    escapeHTML: value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
  };
  assert(historyStart >= 0 && historyEnd > historyStart, 'O histórico clínico deve permanecer isolável para teste.');
  vm.runInNewContext(js.slice(historyStart, historyEnd), historyContext);
  const superseded = historyContext.clinicalHistory('anamnese');
  assert.match(superseded, /Retificado/);
  assert.doesNotMatch(superseded, /Imprimir \/ salvar PDF/);
  historyContext.patientClinical.anamneses.push({ id: 12, status: 'finalizado', criadoEm: '2026-12-02', conteudo: { queixa_principal: 'Documento vigente' } });
  assert.match(historyContext.clinicalHistory('anamnese'), /Imprimir \/ salvar PDF/);
  console.log('Anamnese, receituários, endpoint contracts e escaping básico: OK');
}
testClinicalFrontendContract();
