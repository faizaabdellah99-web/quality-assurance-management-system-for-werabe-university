// Werabe University course plan and coverage report forms, used for both filling in and printing.
import { Plus, X } from 'lucide-react';
import { fmtDate } from './ui';

const MATERIALS = 'LCD\nMarker\nImage and Video\nReference books\nHand-outs\nPower Point\nWorksheets\nManuals and Guides\nDesktop Computers';
const METHODS = 'Lecture\nProject Based\nGroup Discussion\nPractical Session';
const SEMESTER = ['', 'I', 'II', 'III'];
const STATUS = [['DELAYED', 'Delayed'], ['PLANNED', 'Same as planned'], ['AHEAD', 'Gone ahead']];
export const percent = (c) => (Number(c.totalChapters) > 0 ? `${Math.round((Number(c.deliveredChapters || 0) / Number(c.totalChapters)) * 1000) / 10}%` : '');
const sum = (list, key) => Math.round((list || []).reduce((s, r) => s + (Number(r[key]) || 0), 0) * 10) / 10;

/** A new draft starts with the usual rows; a report copies the course plan. */
export function startContent(doc) {
  const saved = doc.draft.content || {};
  if (Object.keys(saved).length) return saved;
  if (!doc.type) {
    return {
      email: doc.teacherId.email || '',
      phone: doc.teacherId.phone || '',
      office: doc.teacherId.office || '',
      targetGroup: `${doc.departmentId.name} `, materials: MATERIALS, methods: METHODS,
      weeks: [{ weeks: '1 and 2', title: '', subtopics: '' }],
      assessments: ['Quiz', 'Mid Exam', 'Project/ Lab exams', 'Final Exam'].map((type) => ({ type, amount: '1', weight: '', date: '' })),
    };
  }
  const plan = doc.plan || {};
  const chapters = (plan.weeks || []).filter((w) => /^chapter/i.test(w.title || '')).length;
  return {
    totalChapters: chapters ? String(chapters) : '', deliveredChapters: '', status: '', year: '',
    assessments: (plan.assessments?.length ? plan.assessments.map((a) => ({ type: a.type, planned: a.weight })) : [{ type: 'Mid', planned: '' }, { type: 'Final Exam', planned: '' }])
      .map((a) => ({ ...a, carried: '' })),
  };
}

// Called as a function (not <Cell />) so inputs keep focus while typing.
const cell = (value, onChange, label, { type = 'text', multi } = {}) => {
  if (!onChange) return <span className="whitespace-pre-wrap">{type === 'date' && value ? fmtDate(value) : value}</span>;
  const props = { className: 'cell', 'aria-label': label, value: value || '', onChange: (e) => onChange(e.target.value) };
  return multi ? <textarea rows={2} {...props} /> : <input type={type} {...props} />;
};
const bullets = (text) => <ul className="list-disc pl-6">{String(text || '').split('\n').filter((l) => l.trim()).map((l, i) => <li key={i}>{l}</li>)}</ul>;

function rowTools(content, onChange, key, blank) {
  const list = content[key] || [];
  return {
    list,
    set: (i, field) => onChange && ((v) => onChange({ ...content, [key]: list.map((r, j) => (j === i ? { ...r, [field]: v } : r)) })),
    remove: (i) => onChange && list.length > 1 && <button type="button" aria-label="Remove row" className="float-right cursor-pointer text-rose-600 print:hidden" onClick={() => onChange({ ...content, [key]: list.filter((_, j) => j !== i) })}><X size={14} /></button>,
    add: (label) => onChange && <button type="button" className="btn-secondary my-1 py-1 font-sans print:hidden" onClick={() => onChange({ ...content, [key]: [...list, blank] })}><Plus size={14} />{label}</button>,
  };
}

function signer(doc, version, level) {
  const a = version && doc.approvals.find((x) => x.versionNo === version.versionNo && x.level === level && x.decision === 'APPROVE');
  return { name: a?.reviewerId?.name || '', date: a ? fmtDate(a.createdAt) : '' };
}
const Sign = ({ title, name, date }) => (
  <div className="space-y-2"><div className="font-bold">{title}</div><div>Name: <u>{name || '\u00a0'.repeat(30)}</u></div><div>Signature: _______________</div><div>Date: <u>{date || '\u00a0'.repeat(30)}</u></div></div>
);

function CoursePlan({ doc, version, content: c, onChange }) {
  const set = (key) => onChange && ((v) => onChange({ ...c, [key]: v }));
  const weeks = rowTools(c, onChange, 'weeks', { weeks: '', title: '', subtopics: '' });
  const tests = rowTools(c, onChange, 'assessments', { type: '', amount: '1', weight: '', date: '' });
  return (
    <div className="wru space-y-4">
      <header className="text-center font-bold uppercase">
        <img src="/wru-logo.png" alt="Werabe University logo" className="mx-auto mb-1 h-24" />
        <div>Werabe University</div><div>{doc.collegeId.name}</div><div>Department of {doc.departmentId.name}</div>
      </header>
      <table><tbody>
        <tr><th className="w-44">Course Titles/Codes</th><th>{doc.courseId.title} / {doc.courseId.code}</th></tr>
        <tr><th>Course Credit Hours</th><td>{doc.courseId.creditHours}</td></tr>
        <tr><th>Course Information</th><td>
          <div>Target Group: {cell(c.targetGroup, set('targetGroup'), 'Target group, for example Information Technology 2nd Year')}</div>
          <div>Academic Year: {doc.termId.year}</div><div>Semester: {SEMESTER[doc.termId.semester]}</div>
        </td></tr>
        <tr><th>Instructor’s Name and Contact Information</th><td>
          <div>Name: {doc.teacherId.name}</div>
          <div>Office: {cell(c.office, set('office'), 'Office')}</div>
          <div>Phone: {cell(c.phone, set('phone'), 'Phone', { type: 'tel' })}</div>
          <div>Email: {cell(c.email, set('email'), 'Email')}</div>
        </td></tr>
        <tr><th>ECTS</th><td>{cell(c.ects, set('ects'), 'ECTS', { type: 'number' })}</td></tr>
      </tbody></table>
      <div>
        <table>
          <thead><tr><th className="w-28">Time Table</th><th>Tasks/Activities to Be Covered</th></tr><tr><th className="text-center!">Weeks</th><th className="text-center!">Topics and Subtopics</th></tr></thead>
          <tbody>{weeks.list.map((w, i) => (
            <tr key={i}>
              <td>{cell(w.weeks, weeks.set(i, 'weeks'), 'Weeks')}</td>
              <td>{weeks.remove(i)}<div className="font-bold">{cell(w.title, weeks.set(i, 'title'), 'Chapter or activity, for example Chapter 1: Array and String')}</div>{cell(w.subtopics, weeks.set(i, 'subtopics'), 'Subtopics, one per line', { multi: true })}</td>
            </tr>
          ))}</tbody>
        </table>
        {weeks.add('Add week')}
      </div>
      <table><tbody>
        <tr><th className="text-center!">MATERIALS AND METHODS TO DELIVER THE COURSE</th></tr>
        <tr><td>
          <b>Materials:</b>{onChange ? cell(c.materials, set('materials'), 'Materials, one per line', { multi: true }) : bullets(c.materials)}
          <b>Methods</b>{onChange ? cell(c.methods, set('methods'), 'Methods, one per line', { multi: true }) : bullets(c.methods)}
        </td></tr>
      </tbody></table>
      <div>
        <table>
          <thead><tr><th className="w-12">S.N.</th><th>Assessment type</th><th className="w-20">Amount</th><th className="w-20">Weight</th><th className="w-44">Time to be delivered</th></tr></thead>
          <tbody>
            {tests.list.map((a, i) => (
              <tr key={i}><td>{i + 1}</td><td>{tests.remove(i)}{cell(a.type, tests.set(i, 'type'), 'Assessment type')}</td><td>{cell(a.amount, tests.set(i, 'amount'), 'Amount', { type: 'number' })}</td><td>{cell(a.weight, tests.set(i, 'weight'), 'Weight', { type: 'number' })}</td><td>{cell(a.date, tests.set(i, 'date'), 'Delivery date', { type: 'date' })}</td></tr>
            ))}
            <tr><th colSpan={3}>Total</th><th className={onChange && sum(tests.list, 'weight') !== 100 ? 'text-rose-600' : ''}>{sum(tests.list, 'weight')}</th><th /></tr>
          </tbody>
        </table>
        {tests.add('Add assessment')}
      </div>
      <table><tbody>
        <tr><th className="w-28">References</th><td><b><i>References and Textbook:</i></b>{onChange ? cell(c.references, set('references'), 'References, one per line', { multi: true }) : bullets(c.references)}</td></tr>
        <tr><th>Approval Section</th><td>
          <div className="grid gap-6 sm:grid-cols-2 print:grid-cols-2">
            <Sign title="Prepared by Instructor" name={doc.teacherId.name} date={version && fmtDate(version.createdAt)} />
            <Sign title="Approved by Department Head" {...signer(doc, version, 'HOD')} />
            <Sign title="Final approved by College Dean" {...signer(doc, version, 'DEAN')} />
          </div>
        </td></tr>
      </tbody></table>
    </div>
  );
}

export function CoverageTables({ rows, onRow }) {
  // rows: [{ course, instructor, content }]; onRow is set only while one teacher fills in the report.
  const percents = rows.map((r) => percent(r.content)).filter(Boolean).map(parseFloat);
  const average = percents.length ? `${Math.round((percents.reduce((a, b) => a + b, 0) / percents.length) * 10) / 10}%` : '';
  const carried = rows.length ? Math.round((rows.reduce((s, r) => s + sum(r.content.assessments, 'carried'), 0) / rows.length) * 10) / 10 : 0;
  const planned = rows.length ? Math.round((rows.reduce((s, r) => s + sum(r.content.assessments, 'planned'), 0) / rows.length) * 10) / 10 : 0;
  const set = (key) => onRow && ((v) => onRow({ ...rows[0].content, [key]: v }));
  const tools = rows.map((r) => rowTools(r.content, onRow, 'assessments', { type: '', planned: '', carried: '' }));
  return (
    <>
      <div className="font-bold underline">1. Course coverage status</div>
      <div className="overflow-x-auto"><table>
        <thead>
          <tr>{['No.', 'Course title', 'Name of instructor', 'Total No chapter', 'No. of chapter delivered', 'No. of chapter remained'].map((t) => <th key={t} rowSpan={2}>{t}</th>)}<th colSpan={5}>Status based on plan (indicate by ‘x’ mark)</th></tr>
          <tr>{[...STATUS.map((s) => s[1]), '% percentage', 'Year'].map((t) => <th key={t}>{t}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(({ course, instructor, content: c }, i) => (
            <tr key={i}>
              <td>{i + 1}</td><td>{course}</td><td>{instructor}</td>
              <td className="w-16">{cell(c.totalChapters, set('totalChapters'), 'Total chapters', { type: 'number' })}</td>
              <td className="w-16">{cell(c.deliveredChapters, set('deliveredChapters'), 'Chapters delivered', { type: 'number' })}</td>
              <td>{c.totalChapters && c.deliveredChapters !== '' && c.deliveredChapters !== undefined ? Number(c.totalChapters) - Number(c.deliveredChapters) : ''}</td>
              {STATUS.map(([value, label]) => (
                <td key={value} className="text-center!">{onRow && <input type="radio" name="status" className="print:hidden" aria-label={label} checked={c.status === value} onChange={() => set('status')(value)} />}
                  {c.status === value && <span className={onRow ? 'hidden print:inline' : ''}>X</span>}</td>
              ))}
              <td>{percent(c)}</td><td className="w-20">{cell(c.year, set('year'), 'Year')}</td>
            </tr>
          ))}
          <tr><th colSpan={9} className="text-right!">Average % percentage</th><th>{average}</th><th /></tr>
        </tbody>
      </table></div>
      <div className="font-bold underline">2. Continuous assessment status</div>
      <div className="overflow-x-auto"><table>
        <thead><tr>{['No.', 'Course title', 'Name of instructor', 'Assessment type', 'Assessment planned (%)', 'Assessment carried out (%)', 'Batch'].map((t) => <th key={t}>{t}</th>)}</tr></thead>
        {rows.map(({ course, instructor, content: c }, i) => (
          <tbody key={i}>
            {tools[i].list.map((a, j) => (
              <tr key={j}>
                {j === 0 && [i + 1, course, instructor].map((v, k) => <td key={k} rowSpan={tools[i].list.length}>{v}</td>)}
                <td>{tools[i].remove(j)}{cell(a.type, tools[i].set(j, 'type'), 'Assessment type')}</td>
                <td>{cell(a.planned, tools[i].set(j, 'planned'), 'Planned percent', { type: 'number' })}</td>
                <td>{cell(a.carried, tools[i].set(j, 'carried'), 'Carried out percent', { type: 'number' })}</td>
                {j === 0 && <td rowSpan={tools[i].list.length}>{c.year}</td>}
              </tr>
            ))}
          </tbody>
        ))}
        <tfoot><tr><th colSpan={4} className="text-right!">Average % percentage</th><th>{planned}%</th><th>{carried}%</th><th /></tr></tfoot>
      </table></div>
      {onRow && tools[0]?.add('Add assessment')}
    </>
  );
}

export function CoverageHeader({ college, department, year, semester }) {
  return (
    <header>
      <div className="text-center font-bold uppercase">Werabe University</div>
      <div>COLLEGE: <b><u>{college}</u></b></div><div>DEPARTMENT: <b><u>{department}</u></b></div>
      <div>YEAR: <b><u>{year}</u></b> SEMESTER: <b><u>{semester}</u></b></div>
      <div className="mt-1">COURSE COVERAGE STATUS AND ASSESSMENT STATUS REPORT / <u>summary of coverage status</u> /</div>
    </header>
  );
}

export const CoverageSignatures = ({ prepared = {}, checked = {}, approved = {} }) => (
  <div className="grid grid-cols-3 gap-4"><Sign title="Prepared by" {...prepared} /><Sign title="Checked by" {...checked} /><Sign title="Approved by" {...approved} /></div>
);

function Coverage({ doc, version, content, onChange }) {
  return (
    <div className="wru space-y-3">
      <CoverageHeader college={doc.collegeId.name} department={doc.departmentId.name} year={content.year} semester={`${SEMESTER[doc.termId.semester]} (${doc.termId.year}, ${doc.type === 'MID' ? 'mid-semester' : 'end of semester'})`} />
      <CoverageTables rows={[{ course: doc.courseId.title, instructor: doc.teacherId.name, content }]} onRow={onChange} />
      <CoverageSignatures prepared={{ name: doc.teacherId.name, date: version && fmtDate(version.createdAt) }} checked={signer(doc, version, 'HOD')} approved={signer(doc, version, 'DEAN')} />
    </div>
  );
}

export default function UniversityForm(props) {
  return props.doc.type ? <Coverage {...props} /> : <CoursePlan {...props} />;
}
