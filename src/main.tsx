import { extension } from './player/extension'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './styles/style.css'
import { AssetLibrary } from './assets/AssetLibrary'
import { loadCatalog } from './assets/catalog'
import { Editor } from './editor/Editor'
import { useStudio } from './workspace/store'
import { useBridge } from './workspace/sync'
import { usePreferences } from './settings/cloudSync'
import { SettingsDialog } from './settings/Settings'
import { Preview, Projects, type LibraryPage } from './projects/Projects'
import './styles/dark.css'
function Workspace() {
  const active = useStudio((s) => s.active)
  const project = useStudio((s) => s.projects.find((p) => p.id === s.active))
  const [view, setView] = useState<LibraryPage>()
  const online = useBridge()
  const revision = useStudio((s) => s.revision)
  const opened = usePreferences()
  const entry = view ?? (!active ? 'list' : undefined)
  return (
    <>
      {active && (
        <ReactFlowProvider key={active + revision}>
          <Editor manage={setView} blocked={!!entry || opened} />
        </ReactFlowProvider>
      )}
      {opened && <SettingsDialog online={online} />}
      {entry === 'assets' ? (
        <AssetLibrary close={() => setView(undefined)} />
      ) : entry === 'preview' ? (
        project && <Preview project={project} close={() => setView(undefined)} />
      ) : (
        entry && <Projects entry={entry} online={online} close={() => setView(undefined)} />
      )}
    </>
  )
}
async function openWorkspace() {
  void loadCatalog(extension)
  const story = new URLSearchParams(location.search).get('story')
  if (story && extension?.open(story)) history.replaceState(null, '', location.pathname)
  createRoot(document.getElementById('root')!).render(<Workspace />)
}
void openWorkspace()
