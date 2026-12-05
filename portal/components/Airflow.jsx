import { useEffect, useRef } from 'react';

export default function Airflow({ heating }) {
  const canvas = useRef(null);
  const controller = useRef(null);
  const mode = useRef(heating);

  useEffect(() => {
    mode.current = heating;
    controller.current?.refresh();
  }, [heating]);

  useEffect(() => {
    let mounted = true;
    import('./flow').then(({ createFlow }) => {
      if (mounted) controller.current = createFlow(canvas.current, () => mode.current);
    }).catch(() => {
      // The room, dial and booking controls remain usable without WebGL.
    });
    return () => {
      mounted = false;
      controller.current?.dispose();
      controller.current = null;
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" />;
}
