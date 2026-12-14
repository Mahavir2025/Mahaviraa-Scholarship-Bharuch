export const folderUrl = 'https://drive.google.com/drive/folders/SYNTHETIC_PHASE04A_FOLDER';
export const pdfUrl = 'https://drive.google.com/file/d/SYNTHETIC_PHASE04A_STANDARD9/view';
export const downloadUrl = 'https://drive.google.com/uc?export=download&id=SYNTHETIC_PHASE04A_STANDARD10';
export const withheldUrl = 'https://drive.google.com/file/d/PRIVATE_PHASE04A_NOT_PUBLISHED/view';
export const formUrl = 'https://docs.google.com/forms/d/e/SYNTHETIC_PHASE04A_FORM/viewform';
export const invalidUrl = 'https://example.invalid/PRIVATE_PHASE04A_INVALID';

const folder = { kind: 'drive-folder', title: 'Official answer key folder', url: folderUrl, published: true };
const standard9 = {
  kind: 'pdf', title: 'Standard 9 answer key', url: pdfUrl, published: true,
  transition: 'Standard 8 to 9', board: 'CBSE', medium: 'English', paper: 'Set A',
};
const standard10 = { kind: 'pdf', title: 'Standard 10 answer key', url: downloadUrl, published: true, board: 'GSEB' };
const science = {
  kind: 'pdf', title: 'Standard 11 — Science', url: withheldUrl, published: false,
  publishedAt: '2026-12-21T15:00:00+05:30',
};

export const examples = {
  unreleased: { catalogue: { enabled: false, resources: [folder, science] }, clarification: { enabled: false, url: formUrl } },
  folder: { catalogue: { enabled: true, resources: [folder] } },
  multiple: { catalogue: { enabled: true, resources: [standard9, standard10] }, clarification: { enabled: true, url: formUrl } },
  partial: { catalogue: { enabled: true, resources: [standard9, science, { title: 'Standard 11 — Commerce', published: false }] } },
  invalid: { catalogue: { enabled: true, resources: [{ ...standard9, url: invalidUrl }] }, clarification: { enabled: true, url: invalidUrl } },
  missing: { catalogue: { enabled: true, resources: [{ ...standard9, url: undefined }] }, clarification: { enabled: true } },
  clarification: { clarification: { enabled: true, url: formUrl } },
};
