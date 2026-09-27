import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import './App.css'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './hooks/useAuth'
import SchoolList from './pages/SchoolList'
import SchoolDetail from './pages/SchoolDetail'
import CreateSchool from './pages/CreateSchool'
import SectorList from './pages/SectorList'
import SectorDetail from './pages/SectorDetail'
import CreateSector from './pages/CreateSector'
import BlockList from './pages/BlockList'
import BlockDetail from './pages/BlockDetail'
import BlockViewer from './pages/BlockViewer'
import CreateBlock from './pages/CreateBlock'
import Sync from './pages/Sync'
import Login from './pages/Login'
import Register from './pages/Register'
import ExploreMap from './pages/ExploreMap'
import ProtectedRoute from './components/ProtectedRoute'

function AuthBanner() {
  const { isAuthenticated, signOut, token } = useAuth()
  return (
    <div style={{ marginBottom: '12px' }}>
      {isAuthenticated ? (
        <>
          <span>Logged in</span> | <button onClick={signOut}>Logout</button>
        </>
      ) : (
        <span>Not logged in</span>
      )}
      {token && <div style={{ fontSize: '0.9rem' }}>Token: {token.slice(0, 12)}...</div>}
    </div>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="App">
          <header className="App-header">
            <h1>Pedra Climbing Guide</h1>
            <p>Phase 3: File Synchronization</p>
            <AuthBanner />
            <nav>
              <Link to="/map">Map</Link> | <Link to="/schools">Schools</Link> | <Link to="/sectors">Sectors</Link> | <Link to="/blocks">Blocks</Link> | <Link to="/sync">Sync</Link> | <Link to="/create-school">Create school</Link> | <Link to="/create-sector">Create sector</Link> | <Link to="/create-block">Create block</Link> | <Link to="/register">Register</Link> | <Link to="/login">Login</Link>
            </nav>
          </header>

        <main>
          <Routes>
            <Route path="/" element={<ExploreMap />} />
            <Route path="/map" element={<ExploreMap />} />
            <Route path="/schools" element={<SchoolList />} />
            <Route path="/schools/:schoolId" element={<SchoolDetail />} />
            <Route path="/sectors" element={<SectorList />} />
            <Route path="/sectors/:sectorId" element={<SectorDetail />} />
            <Route path="/blocks" element={<BlockList />} />
            <Route path="/blocks/:blockId" element={<BlockDetail />} />
            <Route path="/blocks/:blockId/viewer" element={<BlockViewer />} />
            <Route path="/sync" element={<ProtectedRoute><Sync /></ProtectedRoute>} />
            <Route path="/create-school" element={<ProtectedRoute><CreateSchool /></ProtectedRoute>} />
            <Route path="/create-sector" element={<ProtectedRoute><CreateSector /></ProtectedRoute>} />
            <Route path="/create-block" element={<ProtectedRoute><CreateBlock /></ProtectedRoute>} />
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
    </AuthProvider>
  )
}

export default App
