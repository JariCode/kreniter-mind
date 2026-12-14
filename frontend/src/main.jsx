import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './index.css'
import App from './App.jsx'
import ThemedClerkProvider from './components/ThemedClerkProvider/ThemedClerkProvider'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemedClerkProvider>
      <App />
    </ThemedClerkProvider>
  </StrictMode>,
)
