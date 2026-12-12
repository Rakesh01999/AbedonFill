import React from 'react';
import ReactDOM from 'react-dom/client';

const SidePanel = () => {
  return (
    <div style={{ width: '300px', padding: '16px' }}>
      <h1>AbedonFill Side Panel</h1>
      <p>Side panel ready.</p>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>
);
