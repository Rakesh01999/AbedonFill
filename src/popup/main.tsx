import React from 'react';
import ReactDOM from 'react-dom/client';

const Popup = () => {
  return (
    <div style={{ width: '300px', padding: '16px' }}>
      <h1>AbedonFill</h1>
      <p>স্বাগতম! (Welcome)</p>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>
);
