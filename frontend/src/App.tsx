import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './App.css'
import { AuthProvider } from './context/AuthContext'
import MapShell from './components/MapShell'

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="App">
          <main>
            <Routes>
              <Route path="/" element={<MapShell />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App