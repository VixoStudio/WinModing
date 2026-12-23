import ProjectBrowser from '../components/ProjectBrowser.jsx';

export default function Search({ initialType = 'modpack', onOpenProject, instances = [] }) {
  return (
    <div>
      <div className="page-header">
        <h1>Поиск</h1>
      </div>
      <ProjectBrowser allowedTypes={['modpack', 'mod', 'resourcepack', 'shader']} initialType={initialType} onOpenProject={onOpenProject} instances={instances} />
    </div>
  );
}
