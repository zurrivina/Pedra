import './App.css'
import { AuthProvider } from './context/AuthContext'
import MapShell from './components/MapShell'
import ErrorBoundary from './components/ErrorBoundary'

function App() {
  return (
    <AuthProvider>
      <div className="App">
        <main>
          <ErrorBoundary>
            <MapShell />
          </ErrorBoundary>
        </main>
      </div>
    </AuthProvider>
  )
}

export default App