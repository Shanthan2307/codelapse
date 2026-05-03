import { BrowserRouter, Route, Routes } from 'react-router-dom'
import EditorPage from './pages/EditorPage'
import ReportPage from './pages/ReportPage'
import './App.css'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<EditorPage />} />
        <Route path="/report/:id" element={<ReportPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
