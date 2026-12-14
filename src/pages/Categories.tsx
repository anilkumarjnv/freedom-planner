import { usePlan } from '../store'
import { Card } from '../ui'
import { CategoriesEditor, TrackerBasicsEditor } from './editors'

/** Category and budget settings for people using only the spending tracker. */
export function Categories() {
  const { profile, update } = usePlan()
  return (
    <>
      <Card title="Categories and budgets"><CategoriesEditor profile={profile} update={update} /></Card>
      <Card title="Income and basics"><TrackerBasicsEditor profile={profile} update={update} /></Card>
      <p className="note center">Changes save automatically. Entries in a category you remove move to "Other".</p>
    </>
  )
}
