import React from 'react';
import ReactDOM from 'react-dom/client';

const Popup = () => {
  return (
    <div style={{ padding: '16px', fontFamily: 'system-ui, sans-serif' }}>
      <h1>Test</h1>
      <button>Click</button>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>
);