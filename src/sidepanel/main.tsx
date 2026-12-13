import React from 'react';
import ReactDOM from 'react-dom/client';

const SidePanel = () => {
  return (
    <div style={{ padding: '20px', fontFamily: 'system-ui, sans-serif', width: '320px', overflowY: 'auto' }}>
      <h1>AbedonFill</h1>
      <p>Side Panel</p>
      <button>Inspect Page</button>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>
);