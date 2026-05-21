// ─── LIMPEZA ÚNICA (remove dados de exemplo salvos anteriormente) ─────────────
const VERSAO_DADOS = 'v2-limpo';
if (localStorage.getItem('ef_versao') !== VERSAO_DADOS) {
  localStorage.removeItem('ef_trabalhos');
  localStorage.setItem('ef_versao', VERSAO_DADOS);
}

// ─── DADOS GLOBAIS ────────────────────────────────────────────────────────────
let trabalhos = JSON.parse(localStorage.getItem('ef_trabalhos') || '[]');
let filtroAtivo = 'todos';
let modalId = null;

// Identificador único do usuário atual (baseado no e-mail da sessão)
function getUserId() {
  const session = JSON.parse(sessionStorage.getItem('ef_session') || 'null');
  return session ? (session.email || session.nome || 'guest') : 'guest';
}

// ─── STATUS INDIVIDUAL POR USUÁRIO ────────────────────────────────────────────
// Cada usuário tem sua própria chave: ef_status_{userId}
// Formato: { "tarefaId": "concluido" | "entregue" | "pendente" }

function getStatusKey() {
  return 'ef_status_' + getUserId();
}

function carregarStatusUsuario() {
  return JSON.parse(localStorage.getItem(getStatusKey()) || '{}');
}

function salvarStatusUsuario(statusMap) {
  localStorage.setItem(getStatusKey(), JSON.stringify(statusMap));
}

function getStatusTarefa(id) {
  const map = carregarStatusUsuario();
  return map[id] || 'pendente';
}

function setStatusTarefa(id, novoStatus) {
  const map = carregarStatusUsuario();
  map[id] = novoStatus;
  salvarStatusUsuario(map);
}

// ─── PERSISTÊNCIA DAS TAREFAS (dados, não status) ─────────────────────────────
function salvar() {
  localStorage.setItem('ef_trabalhos', JSON.stringify(trabalhos));
}

// ─── UTILITÁRIOS DE DATA ──────────────────────────────────────────────────────
function hoje() {
  return new Date(new Date().toDateString());
}

function diasRestantes(dataStr) {
  const entrega = new Date(dataStr + 'T00:00:00');
  return Math.ceil((entrega - hoje()) / (1000 * 60 * 60 * 24));
}

function formatarData(dataStr) {
  const [y, m, d] = dataStr.split('-');
  return `${d}/${m}/${y}`;
}

// ─── STATUS AUTO (considera status individual do usuário) ─────────────────────
function statusAuto(t) {
  const statusPessoal = getStatusTarefa(t.id);

  // Se o usuário já marcou como entregue ou concluído, respeita
  if (statusPessoal === 'entregue' || statusPessoal === 'concluido') return statusPessoal;

  // Caso contrário, calcula com base na data
  const dias = diasRestantes(t.data);
  if (dias <= 3) return 'urgente';
  return 'pendente';
}

// ─── ADICIONAR TRABALHO (só moderador) ───────────────────────────────────────
function adicionarTrabalho() {
  const nome    = document.getElementById('nome').value.trim();
  const materia = document.getElementById('materia').value.trim();
  const data    = document.getElementById('data').value;
  const tipo    = document.getElementById('tipo').value;
  const notas   = document.getElementById('notas').value.trim();

  if (!nome || !data) { mostrarToast('Preencha nome e data!'); return; }

  const t = {
    id: Date.now(),
    nome, materia, data, tipo, notas,
    criadoEm: new Date().toISOString()
  };

  trabalhos.unshift(t);
  salvar();
  renderTudo();

  document.getElementById('nome').value    = '';
  document.getElementById('materia').value = '';
  document.getElementById('data').value    = '';
  document.getElementById('notas').value   = '';
  mostrarToast(`"${nome}" adicionado!`);
}

// ─── FILTRO ───────────────────────────────────────────────────────────────────
function filtrar(f, el) {
  filtroAtivo = f;
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  renderLista();
}

// ─── RENDER DA LISTA ──────────────────────────────────────────────────────────
function renderLista() {
  const lista = document.getElementById('task-list');

  let filtrados = trabalhos.map(t => ({ ...t, _status: statusAuto(t) }));

  if (filtroAtivo !== 'todos') {
    filtrados = filtrados.filter(t => t._status === filtroAtivo);
  }

  // Ordenar: urgentes primeiro, depois por data
  filtrados.sort((a, b) => {
    const prioridade = { urgente: 0, pendente: 1, concluido: 2, entregue: 3 };
    if (prioridade[a._status] !== prioridade[b._status])
      return prioridade[a._status] - prioridade[b._status];
    return new Date(a.data) - new Date(b.data);
  });

  if (filtrados.length === 0) {
    lista.innerHTML = `<div class="empty">Nenhum trabalho nesta categoria.</div>`;
    document.getElementById('count-label').textContent = '0 trabalhos';
    return;
  }

  document.getElementById('count-label').textContent =
    `${filtrados.length} trabalho${filtrados.length > 1 ? 's' : ''}`;

  lista.innerHTML = filtrados.map(t => {
    const dias = diasRestantes(t.data);
    let diasTxt, diasClass;

    if (t._status === 'entregue')       { diasTxt = 'entregue';               diasClass = 'muted'; }
    else if (t._status === 'concluido') { diasTxt = 'concluído';              diasClass = 'green'; }
    else if (dias < 0)                  { diasTxt = `${Math.abs(dias)}d atrasado`; diasClass = 'red'; }
    else if (dias === 0)                { diasTxt = 'hoje!';                  diasClass = 'red'; }
    else if (dias === 1)                { diasTxt = 'amanhã';                 diasClass = 'red'; }
    else if (dias <= 3)                 { diasTxt = `${dias}d`;               diasClass = 'yellow'; }
    else                                { diasTxt = `${dias}d`;               diasClass = 'green'; }

    const check = (t._status === 'concluido' || t._status === 'entregue');

    return `
      <div class="task-card ${t._status}" onclick="abrirModal(${t.id})">
        <div class="task-check ${check ? 'done' : ''}" onclick="toggleConcluido(event, ${t.id})">
          ${check ? '✓' : ''}
        </div>
        <div class="task-info">
          <div class="task-name" style="${check ? 'text-decoration:line-through;opacity:0.5' : ''}">${t.nome}</div>
          <div class="task-meta">
            <span class="tag ${t._status}">${t._status}</span>
            ${t.materia ? `<span>${t.materia}</span>` : ''}
            <span>${t.tipo}</span>
          </div>
        </div>
        <div class="task-right">
          <div class="task-date">${formatarData(t.data)}</div>
          <div class="task-dias ${diasClass}">${diasTxt}</div>
        </div>
      </div>
    `;
  }).join('');
}

// ─── TOGGLE CONCLUÍDO (status individual) ─────────────────────────────────────
function toggleConcluido(e, id) {
  e.stopPropagation();
  const statusAtual = getStatusTarefa(id);
  const novoStatus = statusAtual === 'concluido' ? 'pendente' : 'concluido';
  setStatusTarefa(id, novoStatus);
  renderTudo();
}

// ─── STATS ────────────────────────────────────────────────────────────────────
function renderStats() {
  const comStatus = trabalhos.map(t => ({ ...t, _status: statusAuto(t) }));
  document.getElementById('stat-total').textContent    = trabalhos.length;
  document.getElementById('stat-urgente').textContent  = comStatus.filter(t => t._status === 'urgente').length;
  document.getElementById('stat-pendente').textContent = comStatus.filter(t => t._status === 'pendente').length;
  document.getElementById('stat-concluido').textContent = comStatus.filter(t =>
    t._status === 'concluido' || t._status === 'entregue'
  ).length;

  const total = trabalhos.length;
  const done  = comStatus.filter(t => t._status === 'concluido' || t._status === 'entregue').length;
  const pct   = total === 0 ? 0 : Math.round((done / total) * 100);
  document.getElementById('pct-label').textContent        = `${pct}%`;
  document.getElementById('progress-fill').style.width = `${pct}%`;
}

// ─── PRÓXIMAS ENTREGAS ────────────────────────────────────────────────────────
function renderUpcoming() {
  const ul = document.getElementById('upcoming-list');
  const pendentes = trabalhos
    .map(t => ({ ...t, _status: statusAuto(t), _dias: diasRestantes(t.data) }))
    .filter(t => t._status !== 'entregue' && t._status !== 'concluido')
    .sort((a, b) => a._dias - b._dias)
    .slice(0, 5);

  if (pendentes.length === 0) {
    ul.innerHTML = `<span style="font-size:0.75rem;color:var(--muted)">nenhuma entrega pendente 🎉</span>`;
    return;
  }

  ul.innerHTML = pendentes.map(t => {
    const cor    = t._dias <= 0 ? 'var(--red)' : t._dias <= 3 ? 'var(--yellow)' : 'var(--green)';
    const diasTxt = t._dias <= 0 ? 'atrasado' : t._dias === 0 ? 'hoje' : `${t._dias}d`;
    return `
      <div class="upcoming-item">
        <div class="upcoming-dot" style="background:${cor}"></div>
        <div class="upcoming-info">
          <div class="upcoming-name">${t.nome}</div>
          <div class="upcoming-sub">${t.materia || t.tipo}</div>
        </div>
        <div class="upcoming-days" style="color:${cor}">${diasTxt}</div>
      </div>
    `;
  }).join('');
}

// ─── RENDER GERAL ─────────────────────────────────────────────────────────────
function renderTudo() {
  renderLista();
  renderStats();
  renderUpcoming();
}

// ─── MODAL ────────────────────────────────────────────────────────────────────
function abrirModal(id) {
  const t = trabalhos.find(x => x.id === id);
  if (!t) return;
  modalId = id;

  const status = statusAuto(t);
  document.getElementById('m-nome').textContent    = t.nome;
  document.getElementById('m-tag').innerHTML       = `<span class="tag ${status}">${status}</span>`;
  document.getElementById('m-materia').textContent = t.materia || '—';
  document.getElementById('m-tipo').textContent    = t.tipo;
  document.getElementById('m-data').textContent    =
    formatarData(t.data) + ` (${diasRestantes(t.data)}d restantes)`;
  document.getElementById('m-notas').textContent   = t.notas || '—';

  const statusPessoal = getStatusTarefa(id);
  document.getElementById('m-btn-concluir').textContent =
    statusPessoal === 'concluido' ? '↩ desfazer conclusão' : '✓ marcar concluído';
  document.getElementById('m-btn-entregar').textContent =
    statusPessoal === 'entregue' ? '↩ desfazer entrega' : '↑ marcar entregue';

  document.getElementById('modal').classList.add('open');
}

function fecharModal() {
  document.getElementById('modal').classList.remove('open');
  modalId = null;
}

// Concluir: status individual do usuário logado
function modalConcluir() {
  const statusAtual = getStatusTarefa(modalId);
  setStatusTarefa(modalId, statusAtual === 'concluido' ? 'pendente' : 'concluido');
  salvarStatusUsuario(carregarStatusUsuario()); // garante persistência
  renderTudo();
  fecharModal();
  mostrarToast('Status atualizado!');
}

// Entregar: status individual do usuário logado
function modalEntregar() {
  const statusAtual = getStatusTarefa(modalId);
  setStatusTarefa(modalId, statusAtual === 'entregue' ? 'pendente' : 'entregue');
  renderTudo();
  fecharModal();
  mostrarToast('Status atualizado!');
}

// Deletar: remove a tarefa para todos (só moderador chega aqui)
function modalDeletar() {
  if (!confirm('Remover este trabalho?')) return;
  trabalhos = trabalhos.filter(x => x.id !== modalId);
  salvar();
  renderTudo();
  fecharModal();
  mostrarToast('Trabalho removido.');
}

document.getElementById('modal').addEventListener('click', e => {
  if (e.target === document.getElementById('modal')) fecharModal();
});

// ─── TOAST ────────────────────────────────────────────────────────────────────
let toastTimer;
function mostrarToast(msg) {
  clearTimeout(toastTimer);
  const toast = document.getElementById('toast');
  document.getElementById('toast-msg').textContent = msg;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// ─── EXPORTAR ─────────────────────────────────────────────────────────────────
function exportar() {
  const linhas = ['Nome,Matéria,Tipo,Data,Meu Status,Notas'];
  trabalhos.forEach(t => {
    linhas.push(`"${t.nome}","${t.materia}","${t.tipo}","${t.data}","${statusAuto(t)}","${t.notas}"`);
  });
  const blob = new Blob([linhas.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'entregas_faculdade.csv';
  a.click();
  mostrarToast('Exportado com sucesso!');
}

// ─── SEMESTRE ─────────────────────────────────────────────────────────────────
const now = new Date();
const sem = now.getMonth() < 6 ? 1 : 2;
document.getElementById('semestre-label').textContent = `${now.getFullYear()}.${sem}`;

// ─── SEM DADOS DE EXEMPLO — lista começa vazia ────────────────────────────────

renderTudo();
