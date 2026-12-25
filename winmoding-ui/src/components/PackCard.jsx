import { DownloadIcon, HeartIcon, CalendarIcon, CheckIcon, BoxIcon } from './Icons.jsx';
import { formatCount, formatRelativeDate } from '../api/modrinth.js';
import { PLATFORM_CHIP } from '../utils/platforms.js';

export default function PackCard({ project, onClick, onDownload, downloading = false, downloaded = false }) {
  return (
    <div className="pack-card" onClick={onClick}>
      {project.featured_gallery || project.gallery?.[0] ? (
        <img className="pack-card-image" src={project.featured_gallery || project.gallery[0]} alt="" loading="lazy" />
      ) : null}
      <div className="pack-card-body">
        <div className="pack-card-title-row">
          {project.icon_url ? (
            <img className="pack-card-icon" src={project.icon_url} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
          ) : (
            <span className="pack-card-icon pack-card-icon-fallback" aria-hidden="true"><BoxIcon width={18} height={18} /></span>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="pack-card-title">{project.title}</div>
            <div className="pack-card-author">{project.author}</div>
          </div>
          <span className={`platform-chip ${project.platform}`}>{PLATFORM_CHIP[project.platform] || 'CF'}</span>
        </div>
        <div className="pack-card-stats">
          <span><DownloadIcon width={14} height={14} /> {formatCount(project.downloads)}</span>
          {project.platform !== 'technic' && <span><HeartIcon width={14} height={14} /> {formatCount(project.follows || 0)}</span>}
          {project.date_modified && <span><CalendarIcon width={14} height={14} /> {formatRelativeDate(project.date_modified)}</span>}
        </div>
        <div className="pack-card-desc">{project.description}</div>
        {onDownload && (
          <button
            className={`btn quick-download-btn pack-card-download ${downloaded ? 'done' : 'btn-primary'}`}
            disabled={downloading || downloaded}
            onClick={(e) => { e.stopPropagation(); onDownload(); }}
          >
            {downloaded ? <CheckIcon width={14} height={14} /> : <DownloadIcon width={14} height={14} />}
            {downloading ? 'Скачивание…' : downloaded ? 'Скачано' : 'Скачать'}
          </button>
        )}
      </div>
    </div>
  );
}
