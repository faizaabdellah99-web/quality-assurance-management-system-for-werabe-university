import { useState } from 'react';
import { Printer } from 'lucide-react';
import { qs } from '../api';
import { useApp, useFetch, Page, Loading, ErrorBox, Empty, Select, termName } from '../ui';
import { CoverageHeader, CoverageTables, CoverageSignatures } from '../forms';

export default function CoverageSummary() {
  const { user } = useApp();
  const terms = useFetch('/terms').data || [];
  const departments = (useFetch('/departments').data || []).filter((d) => user.role === 'QA_DIRECTORATE' || d.collegeId?._id === user.collegeId?._id);
  const [termId, setTermId] = useState('');
  const [type, setType] = useState('MID');
  const [dep, setDep] = useState('');
  const term = terms.find((t) => t._id === termId) || terms[0];
  const departmentId = user.role === 'HOD' ? user.departmentId?._id : dep || departments[0]?._id;
  const { data, error } = useFetch(term && departmentId ? `/coverage-summary${qs({ termId: term._id, type, departmentId })}` : null);
  const department = departments.find((d) => d._id === departmentId);
  const years = [...new Set((data || []).map((r) => r.content.year).filter(Boolean))].join(', ');
  return (
    <Page title="Coverage summary sheet" subtitle="All submitted reports of one department on the university form."
      actions={<button type="button" className="btn-secondary" onClick={() => window.print()}><Printer size={15} />Print / PDF</button>}>
      <div className="flex flex-wrap gap-3 print:hidden">
        <div className="w-48"><Select value={term?._id} onChange={setTermId} options={terms.map((t) => [t._id, termName(t)])} /></div>
        <select aria-label="Report type" className="input w-48" value={type} onChange={(e) => setType(e.target.value)}><option value="MID">Mid-semester</option><option value="END">End of semester</option></select>
        {user.role !== 'HOD' && <div className="w-64"><Select value={departmentId} onChange={setDep} options={departments.map((d) => [d._id, d.name])} placeholder="Department" /></div>}
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {!data ? !error && <Loading /> : !data.length ? <div className="card"><Empty>No submitted reports for this selection.</Empty></div> : (
        <div className="card wru space-y-3 print:border-0 print:p-0 print:shadow-none">
          <CoverageHeader college={department?.collegeId?.name} department={department?.name} year={years} semester={`${['', 'I', 'II', 'III'][term.semester]} (${term.year})`} />
          <CoverageTables rows={data} />
          <CoverageSignatures />
        </div>
      )}
    </Page>
  );
}
