import { useRef, useState } from 'react';
import { Upload, X, Image as ImageIcon } from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';

export default function MediaUploader({
  images = [],
  onChange,
  onBusyChange,
  disabled = false,
  multiple = false,
  category = 'products'
}) {
  const picker = useRef(null);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  const available = multiple ? Math.max(0, 12 - images.length) : 1;

  async function handleUpload(event) {
    const files = Array.from(event.target.files || []);

    event.target.value = '';

    if (!files.length || busy || disabled) return;

    if (files.length > available) {
      setError(`You can upload up to ${available} more images.`);
      return;
    }

    if (files.some(file => file.size > 8 * 1024 * 1024)) {
      setError('Each image must be smaller than 8 MB.');
      return;
    }

    setBusy(true);
    onBusyChange?.(true);
    setError('');

    const nextImages = multiple ? [...images] : [];

    try {
      for (let index = 0; index < files.length; index++) {

        setProgress(`Uploading ${index + 1} of ${files.length}...`);

        const form = new FormData();

        form.append('file', files[index]);
        form.append('category', category);

        const { data } = await api.post(
          '/admin/media/upload',
          form,
          {
            headers: {
              'Content-Type': 'multipart/form-data'
            }
          }
        );

        nextImages.push(data.file.url);

        onChange([...nextImages]);
      }

      setProgress('Upload completed');

    } catch (err) {
      setError(errorMessage(err));
      setProgress('');

    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  function remove(index) {
    onChange(images.filter((_, i) => i !== index));
  }

  function makeMain(index) {
    onChange([
      images[index],
      ...images.filter((_, i) => i !== index)
    ]);
  }

  return (
    <div className="media-uploader">

      {images.length > 0 && (
        <div className="media-preview-grid">
          {images.map((url, index) => (
            <div className="media-preview" key={`${url}-${index}`}>

              <img src={url}
                alt={`Uploaded image ${index + 1}`} />

              <button type="button"
                className="media-remove"
                aria-label="Remove image"
                disabled={busy || disabled}
                onClick={() => remove(index)}>
                <X size={15} />
              </button>

              {multiple && (
                index === 0 ? (
                  <span className="media-main-label">Main Image</span>
                ) : (
                  <button type="button"
                    className="media-main-button"
                    disabled={busy || disabled}
                    onClick={() => makeMain(index)}>
                    Set as Main
                  </button>
                )
              )}

            </div>
          ))}
        </div>
      )}

      <input ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple={multiple}
        onChange={handleUpload}
        hidden />

      <button type="button"
        className="media-upload-area"
        disabled={busy || disabled || available === 0}
        onClick={() => picker.current?.click()}>

        {busy ? <Upload size={27} /> : <ImageIcon size={30} />}

        <strong>
          {busy
            ? progress
            : images.length && !multiple
              ? 'Replace Image'
              : multiple
                ? 'Upload Product Images'
                : 'Upload Image'}
        </strong>

        <small>JPG, PNG, WebP, GIF · Max 8 MB</small>

      </button>

      {progress && !busy && (
        <small className="media-success">{progress}</small>
      )}

      {error && (
        <div className="alert error">{error}</div>
      )}
    </div>
  );
}
