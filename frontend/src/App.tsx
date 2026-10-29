import './App.css'
import { AuthProvider } from './context/AuthContext'
import MapShell from './components/MapShell'

function App() {
  return (
    <AuthProvider>
      <div className="App">
        <main>
          <MapShell />
        </main>
      </div>
    </AuthProvider>
  )
}

export default App