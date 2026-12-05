import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Landing from './pages/Landing.js';
import Login from './pages/Login.js';
import Invite from './pages/Invite.js';
const route = (location.hash.slice(1) || '/');
createRoot(document.getElementById('root')).render(_jsx(MemoryRouter, { initialEntries: [route], children: _jsxs(Routes, { children: [_jsx(Route, { path: "/", element: _jsx(Landing, {}) }), _jsx(Route, { path: "/login", element: _jsx(Login, {}) }), _jsx(Route, { path: "/invite", element: _jsx(Invite, {}) }), _jsx(Route, { path: "/app", element: _jsx("p", { style: { padding: 40 }, children: "[/app placeholder]" }) })] }) }));
