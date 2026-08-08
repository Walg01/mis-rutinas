import { useCallback } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ImageViewer from '../components/ImageViewer';

/**
 * The route wrapper around `ImageViewer` — specification 7.7.
 *
 * Being a route of its own is what makes Android's physical back button close
 * the viewer. All the gestures live in the component, which the routine editor
 * mounts directly as an overlay instead (it cannot navigate away without losing
 * the routine it is holding in memory).
 */
export default function ImageViewerScreen() {
  const { exerciseId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  const requested = searchParams.get('i');
  const initialIndex = requested === null ? null : Number.parseInt(requested, 10);

  /**
   * Closing goes back in history so the viewer behaves like a layer over the
   * screen that opened it. Opened from a pasted link there is nothing to go back
   * to, so it falls back to the exercise detail instead of leaving the app.
   */
  const close = useCallback(() => {
    if (location.key === 'default') {
      navigate(exerciseId ? `/ejercicios/${exerciseId}` : '/ejercicios', { replace: true });
    } else {
      navigate(-1);
    }
  }, [location.key, navigate, exerciseId]);

  return <ImageViewer exerciseId={exerciseId} initialIndex={initialIndex} onClose={close} />;
}
