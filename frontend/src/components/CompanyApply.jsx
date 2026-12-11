import { useState } from 'react'
import { Panel } from './DashboardShell'
import { Button, Field } from './ui'
import { ChipGroup } from './FormBits'
import { useFinish } from '../lib/useFinish'
import { useConfirm } from './ConfirmDialog'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { INDUSTRIES, SIZES } from '../lib/profileOptions'
import { PHOTOS, src } from '../lib/fieldPhotos'

/*
  The For companies tab for visitors and adopters. Setup no longer asks what kind of account someone
  wants; a person who is here for their company switches from this tab. The switch needs no approval
  and happens at once, and the dashboard turns into the company one.
*/

export default function CompanyApply() {
  const { setUser } = useAuth()
  const [data, setData] = useState({ company: '', designation: '', industry: '', size: '' })
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [status, run] = useFinish()
  const [dialog, confirm] = useConfirm()
  const set = (k, v) => setData((d) => ({ ...d, [k]: v }))

  const send = async (e) => {
    e.preventDefault()
    const ok = await confirm({
      title: 'Switch to a company account?',
      body: 'Your dashboard becomes the company one, with a portfolio of funded plots, plot health and reports. Mangroves you already adopted stay on your account. Volunteering is for personal accounts, so a volunteer request still waiting is withdrawn.',
      details: [
        ['Company', data.company || 'Not given'],
        ['Industry', data.industry || 'Not chosen'],
        ['Employees', data.size || 'Not chosen'],
      ],
      yes: 'Switch account',
      no: 'Not yet',
    })
    if (!ok) return
    setErrors({})
    setMessage('')
    try {
      const { user: next } = await run(() => api('POST', '/me/company-account', data))
      setUser(next)
    } catch (err) {
      setErrors(err.fields ?? (err.field ? { [err.field]: err.message } : {}))
      setMessage(err.fields || err.field ? '' : err.message)
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
      <section className="overflow-hidden rounded-[22px] bg-ink text-paper">
        <img src={src(PHOTOS.rows, 800)} alt={PHOTOS.rows.alt} className="h-48 w-full object-cover" style={{ objectPosition: PHOTOS.rows.focus }} />
        <div className="p-6">
          <p className="font-display text-[1.9rem] leading-tight">Run a carbon project as a company</p>
          <p className="mt-3 text-paper/80">
            Fund whole plots, plant them with your team and get a checked photo record of every plot for carbon and ESG reporting.
          </p>
          <ul className="mt-5 space-y-2 text-sm text-paper/85">
            {['A portfolio of the plots you fund', 'Plot health from every survey visit', 'Reports for carbon and ESG'].map((f) => (
              <li key={f} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-leaf-2" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Panel title="Switch to a company account" meta="Tell us about the company. It shows on your portfolio and on the reports.">
        <form onSubmit={send} noValidate>
          <Field label="Company name" value={data.company} onChange={(e) => set('company', e.target.value)} error={errors.company} touched className="max-w-md" />
          <Field label="Your designation" placeholder="CSR manager" value={data.designation} onChange={(e) => set('designation', e.target.value)} error={errors.designation} touched className="max-w-md" />
          <ChipGroup label="Industry" options={INDUSTRIES} value={data.industry ? [data.industry] : []} onToggle={(v) => set('industry', v)} error={errors.industry} />
          <ChipGroup label="Number of employees" options={SIZES} value={data.size ? [data.size] : []} onToggle={(v) => set('size', v)} error={errors.size} />
          <Button type="submit" status={status} doneLabel="Switched" arrow>
            Switch account
          </Button>
          {message ? <p className="mt-3 text-sm text-rust">{message}</p> : null}
        </form>
      </Panel>
      {dialog}
    </div>
  )
}
