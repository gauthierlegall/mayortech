import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const bundled = await build({
  entryPoints: [fileURLToPath(new URL('./model.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  logLevel: 'silent',
});
const {
  emptyWorkspace,
  formatDate,
  projectFromApi,
  confirmedActionsFromApi,
  documentFromApi,
  messageFromApi,
  historyFromApi,
} = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));

describe('Workspace Model Projections (mjs)', () => {
  it('creates an empty workspace with default collections', () => {
    const ws = emptyWorkspace();
    assert.deepEqual(ws.projects, []);
    assert.deepEqual(ws.actions, []);
    assert.deepEqual(ws.messages, []);
    assert.deepEqual(ws.documents, []);
    assert.deepEqual(ws.history, []);
    assert.equal(ws.messageTotal, 0);
    assert.equal(ws.messagesComplete, true);
  });

  it('formats French dates correctly', () => {
    assert.equal(formatDate('2026-11-18'), '18 novembre');
    assert.equal(formatDate('2026-11-18', 'Non renseignée', true), '18 novembre 2026');
    assert.equal(formatDate(null), 'Non renseignée');
    assert.equal(formatDate('invalid-date'), 'Non renseignée');
  });

  it('leaves unreported owners and deadlines unset, even for a sample reference', () => {
    const proj = projectFromApi({
      id: 'p1',
      name: 'Rénovation école des Alizés',
      reference: 'TRV-2026-014',
      status: 'in_progress',
    });
    assert.equal(proj.id, 'p1');
    assert.equal(proj.title, 'Rénovation école des Alizés');
    assert.equal(proj.ref, 'TRV-2026-014');
    assert.equal(proj.status, 'En cours');
    assert.equal(proj.owner, '');
    assert.equal(proj.delivery, '');
    assert.equal(proj.deadline, '');
  });

  it('preserves a cleared owner and deadline on an imported dossier', () => {
    const proj = projectFromApi({ id: 'xlsx-1', reference: 'XLSX-001', owner: 'Ancien responsable' }, {
      properties: { values: { service_owner: '', deadline: '' } },
      facts: [{ field: 'deadline', status: 'accepted', value: '2026-12-18' }],
    });
    assert.equal(proj.owner, '');
    assert.equal(proj.initials, '');
    assert.equal(proj.deadline, '');
    assert.equal(proj.delivery, '');
  });

  it('projects confirmed actions from detail payload', () => {
    const detail = {
      actions: [
        {
          id: 'act-1',
          field: 'action.order_wood',
          status: 'accepted',
          value: {
            title: 'Commander le bois douglas',
            status: 'À faire',
            priority: 'Haute',
          },
        },
      ],
    };
    const actions = confirmedActionsFromApi(detail, 'proj-1');
    assert.equal(actions.length, 1);
    assert.equal(actions[0].id, 'act-1');
    assert.equal(actions[0].projectId, 'proj-1');
    assert.equal(actions[0].title, 'Commander le bois douglas');
    assert.equal(actions[0].status, 'À faire');
  });

  it('projects document and message from API correctly', () => {
    const doc = documentFromApi(
      {
        id: 'doc-1',
        filename: 'devis.pdf',
        available: true,
        media_type: 'application/pdf',
        sha256: 'abcdef123456',
      },
      'proj-1'
    );
    assert.equal(doc.id, 'doc-1');
    assert.equal(doc.name, 'devis.pdf');
    assert.equal(doc.available, true);
    assert.equal(doc.file, '/api/v1/documents/doc-1/download');

    const msg = messageFromApi({
      id: 'msg-1',
      project_id: 'proj-1',
      sender: 'CTM Plougastel <ctm@plougastel.bzh>',
      subject: 'Planning voirie',
      body: 'Travaux confirmés',
      read: true,
    });
    assert.equal(msg.id, 'msg-1');
    assert.equal(msg.email, 'ctm@plougastel.bzh');
    assert.equal(msg.read, true);
  });

  it('projects history entry from API provenance', () => {
    const h = historyFromApi({
      id: 'h-1',
      project_id: 'proj-1',
      action: 'candidate.accepted',
      actor_label: 'Dominique Cap',
      provenance: { source_title: 'Courrier CTM' },
      created_at: '2026-11-20T10:00:00Z',
    });
    assert.equal(h.id, 'h-1');
    assert.equal(h.title, 'Information confirmée');
    assert.equal(h.author, 'Dominique Cap');
    assert.equal(h.detail, 'Courrier CTM');
  });
});
