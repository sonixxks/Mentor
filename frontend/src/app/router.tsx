import { lazy, Suspense } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom'
import { PageLoader } from '../components/PageLoader'
import { AuthLayout } from '../layouts/AuthLayout'
import { CabinetLayout } from '../layouts/CabinetLayout'
import { getRole, getToken, homeByRole } from '../lib/auth'
import { LoginPage } from '../pages/auth/LoginPage'
import { RequireAuth } from './RequireAuth'

function load<T>(loader: () => Promise<T>, name: keyof T) {
  return lazy(async () => ({ default: (await loader())[name] as ComponentType }))
}

const RegisterPage = load(() => import('../pages/auth/RegisterPage'), 'RegisterPage')
const VerifyEmailPage = load(() => import('../pages/auth/VerifyEmailPage'), 'VerifyEmailPage')
const ResetPasswordPage = load(() => import('../pages/auth/ResetPasswordPage'), 'ResetPasswordPage')
const InvitationPage = load(() => import('../pages/auth/InvitationPage'), 'InvitationPage')
const YandexCallbackPage = load(
  () => import('../pages/auth/YandexCallbackPage'),
  'YandexCallbackPage',
)
const OnboardingPage = load(() => import('../pages/onboarding/OnboardingPage'), 'OnboardingPage')
const LandingPage = load(() => import('../pages/LandingPage'), 'LandingPage')
const ComingSoonPage = load(() => import('../pages/ComingSoonPage'), 'ComingSoonPage')
const NotFoundPage = load(() => import('../pages/NotFoundPage'), 'NotFoundPage')
const FaqPage = load(() => import('../pages/FaqPage'), 'FaqPage')
const ChatPage = load(() => import('../pages/chat/ChatPage'), 'ChatPage')
const CalendarPage = load(() => import('../pages/calendar/CalendarPage'), 'CalendarPage')
const NotificationsPage = load(() => import('../pages/NotificationsPage'), 'NotificationsPage')

const StudentCabinet = load(() => import('../pages/student/StudentCabinet'), 'StudentCabinet')
const StudentCatalog = load(() => import('../pages/student/StudentCatalog'), 'StudentCatalog')
const MentorProfilePage = load(
  () => import('../pages/student/MentorProfilePage'),
  'MentorProfilePage',
)
const ComparePage = load(() => import('../pages/student/ComparePage'), 'ComparePage')
const StudentRequestsPage = load(
  () => import('../pages/student/StudentRequestsPage'),
  'StudentRequestsPage',
)
const WorkspacePage = load(() => import('../pages/student/WorkspacePage'), 'WorkspacePage')
const StudentProfilePage = load(
  () => import('../pages/student/StudentProfilePage'),
  'StudentProfilePage',
)

const MentorDashboard = load(() => import('../pages/mentor/MentorDashboard'), 'MentorDashboard')
const MentorRequestsPage = load(
  () => import('../pages/mentor/MentorRequestsPage'),
  'MentorRequestsPage',
)
const MentorStudentsIndex = load(
  () => import('../pages/mentor/MentorStudentPage'),
  'MentorStudentsIndex',
)
const MentorStudentPage = load(
  () => import('../pages/mentor/MentorStudentPage'),
  'MentorStudentPage',
)
const MyProfilePage = load(() => import('../pages/mentor/MyProfilePage'), 'MyProfilePage')
const ProgramsPage = load(() => import('../pages/mentor/ProgramsPage'), 'ProgramsPage')

const CuratorPairsPage = load(() => import('../pages/curator/CuratorPairsPage'), 'CuratorPairsPage')
const CuratorMatchingPage = load(
  () => import('../pages/curator/CuratorMatchingPage'),
  'CuratorMatchingPage',
)
const CuratorVerifyPage = load(
  () => import('../pages/curator/CuratorVerifyPage'),
  'CuratorVerifyPage',
)

const AdminUsersPage = load(() => import('../pages/admin/AdminUsersPage'), 'AdminUsersPage')

function page(element: ReactNode) {
  return <Suspense fallback={<PageLoader />}>{element}</Suspense>
}

function RequireGuest() {
  const token = getToken()
  const role = getRole()

  if (token && role) {
    return <Navigate to={homeByRole[role]} replace />
  }

  return <Outlet />
}

function RootRedirect() {
  const token = getToken()
  const role = getRole()

  if (token && role) {
    return <Navigate to={homeByRole[role]} replace />
  }

  return page(<LandingPage />)
}

export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },

  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: page(<RegisterPage />) },
    ],
  },

  {
    element: <AuthLayout />,
    children: [
      { path: '/verify-email', element: page(<VerifyEmailPage />) },
      { path: '/reset-password', element: page(<ResetPasswordPage />) },
      { path: '/invitation', element: page(<InvitationPage />) },
      { path: '/auth/yandex', element: page(<YandexCallbackPage />) },
    ],
  },

  {
    element: <RequireAuth roles={['student', 'mentor']} />,
    children: [{ path: '/onboarding/:role/:step', element: page(<OnboardingPage />) }],
  },

  {
    element: <RequireAuth roles={['student']} />,
    children: [
      {
        element: <CabinetLayout />,
        children: [
          { path: '/student', element: page(<StudentCabinet />) },
          { path: '/student/catalog', element: page(<StudentCatalog />) },
          {
            path: '/student/mentors/:id',
            element: page(<MentorProfilePage />),
            handle: { title: 'Профиль наставника', back: true },
          },
          {
            path: '/student/compare',
            element: page(<ComparePage />),
            handle: { title: 'Сравнение наставников', back: true },
          },
          { path: '/student/requests', element: page(<StudentRequestsPage />) },
          { path: '/student/workspace', element: page(<WorkspacePage />) },
          { path: '/student/calendar', element: page(<CalendarPage />) },
          {
            path: '/student/notifications',
            element: page(<NotificationsPage />),
            handle: { title: 'Уведомления' },
          },
          { path: '/student/chat', element: page(<ChatPage />) },
          { path: '/student/chat/:id', element: page(<ChatPage />) },
          { path: '/student/faq', element: page(<FaqPage />) },
          {
            path: '/student/profile',
            element: page(<StudentProfilePage />),
            handle: { title: 'Профиль и настройки' },
          },
          { path: '/student/*', element: page(<ComingSoonPage />) },
        ],
      },
    ],
  },

  {
    element: <RequireAuth roles={['mentor']} />,
    children: [
      {
        element: <CabinetLayout />,
        children: [
          { path: '/mentor', element: page(<MentorDashboard />), handle: { greeting: true } },
          { path: '/mentor/requests', element: page(<MentorRequestsPage />) },
          { path: '/mentor/students', element: page(<MentorStudentsIndex />) },
          { path: '/mentor/students/:id', element: page(<MentorStudentPage />) },
          { path: '/mentor/calendar', element: page(<CalendarPage />) },
          {
            path: '/mentor/notifications',
            element: page(<NotificationsPage />),
            handle: { title: 'Уведомления' },
          },
          { path: '/mentor/chat', element: page(<ChatPage />) },
          { path: '/mentor/chat/:id', element: page(<ChatPage />) },
          { path: '/mentor/faq', element: page(<FaqPage />) },
          { path: '/mentor/profile', element: page(<MyProfilePage />) },
          { path: '/mentor/profile/programs', element: page(<ProgramsPage />) },
          { path: '/mentor/*', element: page(<ComingSoonPage />) },
        ],
      },
    ],
  },

  {
    element: <RequireAuth roles={['curator', 'admin']} />,
    children: [
      {
        element: <CabinetLayout />,
        children: [
          { path: '/curator', element: page(<CuratorPairsPage />) },
          { path: '/curator/matching', element: page(<CuratorMatchingPage />) },
          { path: '/curator/verify', element: page(<CuratorVerifyPage />) },
          { path: '/curator/*', element: page(<ComingSoonPage />) },
        ],
      },
    ],
  },

  {
    element: <RequireAuth roles={['admin']} />,
    children: [
      {
        element: <CabinetLayout />,
        children: [
          { path: '/admin', element: page(<AdminUsersPage />) },
          { path: '/admin/*', element: page(<ComingSoonPage />) },
        ],
      },
    ],
  },

  { path: '*', element: page(<NotFoundPage />) },
])
