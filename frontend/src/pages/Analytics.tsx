import { api } from '../api'
import ReportSections from '../ReportSections'
import { Card, ErrorNote, Loading, useLoad } from '../ui'

const load = () => api.reportPreview('eda', '')

export default function Analytics() {
  const { data, error, reload } = useLoad(load)
  if (error) return <ErrorNote message={error} retry={reload} />
  if (!data) return <Loading />
  return (
    <Card title="Analytics of the selected dataset">
      <p className="mb-3 font-semibold">{data.notice}</p>
      {/* The two closing sections are about models, so they are left out here. */}
      <ReportSections report={{ ...data, sections: data.sections.slice(0, -2) }} />
    </Card>
  )
}
