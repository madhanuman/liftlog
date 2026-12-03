import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/doto/latin-900.css';
import './styles.css';

function Placeholder() {
  return (
    <div className="screen grad">
      <div className="scroll">
        <h1 style={{ margin: '20px 0', fontSize: 30, fontWeight: 600, letterSpacing: -1 }}>LiftLog</h1>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Placeholder />
  </StrictMode>,
);
