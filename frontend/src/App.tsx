import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './App.css'
import { AuthProvider } from './context/AuthContext'
import MapShell from './components/MapShell'
import BlockViewer from './pages/BlockViewer'

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="App">
          <main>
            <Routes>
              <Route path="/" element={<MapShell />} />
              <Route path="/blocks/:blockId/viewer" element={<BlockViewer />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App