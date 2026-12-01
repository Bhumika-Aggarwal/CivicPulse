import L from 'leaflet';

export function createComplaintPinIcon(priority: string, status: string): L.DivIcon {
  let color = '#0284c7'; // default sky-600
  if (status === 'RESOLVED') {
    color = '#10b981'; // emerald-500
  } else if (priority === 'URGENT') {
    color = '#e11d48'; // rose-600
  } else if (priority === 'HIGH') {
    color = '#d97706'; // amber-600
  } else if (status === 'IN_PROGRESS' || status === 'ON_THE_WAY' || status === 'ARRIVED') {
    color = '#7c3aed'; // violet-600
  }

  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -34],
    html: `
      <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="${color}" stroke="#ffffff" stroke-width="2"/>
        <circle cx="14" cy="14" r="5" fill="#ffffff"/>
      </svg>
    `,
  });
}

export function createWorkerPinIcon(isStale: boolean): L.DivIcon {
  const fill = isStale ? '#f59e0b' : '#0284c7';
  const ring = isStale ? 'rgba(245, 158, 11, 0.25)' : 'rgba(14, 165, 233, 0.35)';

  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
    html: `
      <div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;inset:0;border-radius:9999px;background:${ring};"></div>
        <div style="width:16px;height:16px;border-radius:9999px;background:${fill};border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
      </div>
    `,
  });
}

export function createSelectorPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [30, 38],
    iconAnchor: [15, 38],
    html: `
      <svg width="30" height="38" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="#0ea5e9" stroke="#0c4a6e" stroke-width="2"/>
        <circle cx="14" cy="14" r="5" fill="#ffffff"/>
      </svg>
    `,
  });
}
