import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import MainLayout from './layouts/MainLayout';
import LoginPage from './pages/LoginPage';
import MainPage from './pages/MainPage';
import StagePage from './pages/StagePage';
import GachaPage from './pages/GachaPage';
import BasePage from './pages/BasePage';
import CharacterListPage from './pages/CharacterListPage';
import CharacterDetailPage from './pages/CharacterDetailPage';
import InventoryPage from './pages/InventoryPage';
import CodexPage from './pages/CodexPage';
import SettingsPage from './pages/SettingsPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route path="/" element={<MainPage />} />
            <Route path="/stage" element={<StagePage />} />
            <Route path="/gacha" element={<GachaPage />} />
            <Route path="/base" element={<BasePage />} />
            <Route path="/characters" element={<CharacterListPage />} />
            <Route path="/characters/:id" element={<CharacterDetailPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/codex" element={<CodexPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
