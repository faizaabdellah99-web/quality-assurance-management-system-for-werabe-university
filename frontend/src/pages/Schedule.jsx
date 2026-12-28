import { useState } from 'react';
import { Plus, Trash2, Clock } from 'lucide-react';
import { api, qs } from '../api';
import { useApp, useFetch, useAction, Page, ErrorBox, Table, Select, FormModal, hhmm, termName } from '../ui';

const DAYS = [['MON', 'Monday'], ['TUE', 'Tuesday'], ['WED', 'Wednesday'], ['THU', 'Thursday'], ['FRI', 'Friday'], ['SAT', 'Saturday']];

export default function Schedule() {
  const { user } = useApp();
  const hod = user.role === 'HOD';
  const terms = useFetch('/terms').data || [];
  const [termId, setTermId] = useState('');
  const term = termId || terms[0]?._id || '';
  const { data, error, reload } = useFetch(`/assignments${qs({ termId: term })}`);
  const courses = useFetch(hod ? '/courses' : null).data || [];
  const teachers = useFetch(hod ? '/teachers' : null).data || [];
  const [modal, setModal] = useState(null);
  const [run] = useAction();
  const items = data || [];
  const remove = (path, text) => window.confirm(text) && run(async () => { await api.del(path); reload(); }, 'Removed');

  return (
    <Page title="Courses & schedule" subtitle={hod ? 'Assign teachers and set the class timetable. Conflicts are refused.' : 'Assigned courses and weekly timetable.'}
      actions={<>
        <div className="w-48"><Select value={term} onChange={setTermId} options={terms.map((t) => [t._id, termName(t)])} placeholder="Term" /></div>
        {hod && <button type="button" className="btn-primary" onClick={() => setModal({ type: 'assign' })}><Plus size={16} />Assign course</button>}
      </>}>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Table empty="No course assignments for this term." head={['Course', 'Teacher', 'Class times', ...(hod ? [''] : [])]}
        rows={items.map((a) => ({ key: a._id, cells: [
          <div><b>{a.courseId.code}</b><div className="text-slate-500">{a.courseId.title}</div></div>, a.teacherId.name,
          <div className="flex flex-wrap gap-1.5">
            {a.slots.map((s) => (
              <span key={s._id} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-2 py-1 text-xs font-medium text-brand-900">
                <Clock size={12} />{s.day} {hhmm(s.startTime)}–{hhmm(s.endTime)} · {s.room}
                {hod && <button type="button" aria-label="Remove class time" className="cursor-pointer" onClick={() => remove(`/schedules/${s._id}`, 'Remove this class time?')}>×</button>}
              </span>
            ))}
            {hod && <button type="button" className="link cursor-pointer text-xs" onClick={() => setModal({ type: 'slot', a })}>+ Add time</button>}
          </div>,
          ...(hod ? [<button type="button" aria-label="Delete assignment" className="cursor-pointer text-slate-400 hover:text-rose-600" onClick={() => remove(`/assignments/${a._id}`, 'Delete this assignment and its class times?')}><Trash2 size={16} /></button>] : []),
        ] }))} />
      <div className="card">
        <h2 className="mb-3 font-bold">Weekly timetable</h2>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {DAYS.map(([key, label]) => (
            <div key={key} className="rounded-lg bg-slate-50 p-2">
              <div className="label text-center">{label}</div>
              {items.flatMap((a) => a.slots.filter((s) => s.day === key).map((s) => ({ ...s, a }))).sort((x, y) => x.startTime - y.startTime).map((s) => (
                <div key={s._id} className="mb-2 rounded-md border-l-4 border-brand-500 bg-white p-2 text-xs shadow-xs">
                  <b>{s.a.courseId.code}</b><div>{hhmm(s.startTime)}–{hhmm(s.endTime)}</div><div className="text-slate-500">{s.room} · {s.a.teacherId.name}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {modal?.type === 'assign' && (
        <FormModal title="Assign a course" initial={{ termId: term }} onClose={() => setModal(null)}
          fields={[
            { name: 'termId', label: 'Term', type: 'select', options: terms.map((t) => [t._id, termName(t)]) },
            { name: 'courseId', label: 'Course', type: 'select', options: courses.filter((c) => c.departmentId?._id === user.departmentId?._id && c.active).map((c) => [c._id, `${c.code} ${c.title}`]) },
            { name: 'teacherId', label: 'Teacher', type: 'select', options: teachers.map((t) => [t._id, t.name]) },
          ]}
          onSubmit={async (v) => { await api.post('/assignments', v); reload(); }} />
      )}
      {modal?.type === 'slot' && (
        <FormModal title={`Class time for ${modal.a.courseId.code}`} onClose={() => setModal(null)}
          fields={[{ name: 'day', label: 'Day', type: 'select', options: DAYS }, { name: 'room', label: 'Room' }, { name: 'start', label: 'Start', type: 'time' }, { name: 'end', label: 'End', type: 'time' }]}
          onSubmit={async (v) => { await api.post('/schedules', { ...v, assignmentId: modal.a._id }); reload(); }} />
      )}
    </Page>
  );
}
