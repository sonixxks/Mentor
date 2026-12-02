import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom'
import { AuthLayout } from '../layouts/AuthLayout'
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage'
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage'
import { OnboardingPage } from '../pages/onboarding/OnboardingPage'
import { CabinetLayout } from '../layouts/CabinetLayout'
import { ComingSoonPage } from '../pages/ComingSoonPage'
import { StudentCabinet } from '../pages/student/StudentCabinet'
import { StudentCatalog } from '../pages/student/StudentCatalog'
import { NotFoundPage } from '../pages/NotFoundPage'
import { RequireAuth } from './RequireAuth'
import { getRole, getToken, homeByRole } from '../lib/auth'
import { MentorProfilePage } from '../pages/student/MentorProfilePage'
import { StudentRequestsPage } from '../pages/student/StudentRequestsPage'
import { MentorRequestsPage } from '../pages/mentor/MentorRequestsPage'
import { WorkspacePage } from '../pages/student/WorkspacePage'
import { MentorDashboard } from '../pages/mentor/MentorDashboard'
import { MentorStudentPage, MentorStudentsIndex } from '../pages/mentor/MentorStudentPage'
import { ChatPage } from '../pages/chat/ChatPage'
import { CuratorPairsPage } from '../pages/curator/CuratorPairsPage'
import { CuratorVerifyPage } from '../pages/curator/CuratorVerifyPage'
import { CuratorMatchingPage } from '../pages/curator/CuratorMatchingPage'
import { FaqPage } from '../pages/FaqPage'
import { InvitationPage } from '../pages/auth/InvitationPage'
import { MyProfilePage } from '../pages/mentor/MyProfilePage'
import { ProgramsPage } from '../pages/mentor/ProgramsPage'
import { StudentProfilePage } from '../pages/student/StudentProfilePage'
import { LandingPage } from '../pages/LandingPage'
import { CalendarPage } from '../pages/calendar/CalendarPage'
import { ComparePage } from '../pages/student/ComparePage'
import { NotificationsPage } from '../pages/NotificationsPage'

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

  return <LandingPage />
}

export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },

  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },

  {
    element: <AuthLayout />,
    children: [
      { path: '/verify-email', element: <VerifyEmailPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/invitation', element: <InvitationPage /> },
    ],
  },

  {
    element: <RequireAuth roles={['student', 'mentor']} />,
    children: [{ path: '/onboarding/:role/:step', element: <OnboardingPage /> }],
  },

  {
    element: <RequireAuth roles={['student']} />,
    children: [
      {
        element: <CabinetLayout />,
        children: [
          { path: '/student', element: <StudentCabinet /> },
          { path: '/student/catalog', element: <StudentCatalog /> },
          {
            path: '/student/mentors/:id',
            element: <MentorProfilePage />,
            handle: { title: 'Профиль наставника', back: true },
          },
          {
            path: '/student/compare',
            element: <ComparePage />,
            handle: { title: 'Сравнение наставников', back: true },
          },
          { path: '/student/requests', element: <StudentRequestsPage /> },
          { path: '/student/workspace', element: <WorkspacePage /> },
          { path: '/student/calendar', element: <CalendarPage /> },
          {
            path: '/student/notifications',
            element: <NotificationsPage />,
            handle: { title: 'Уведомления' },
          },
          { path: '/student/chat', element: <ChatPage /> },
          { path: '/student/chat/:id', element: <ChatPage /> },
          { path: '/student/faq', element: <FaqPage /> },
          {
            path: '/student/profile',
            element: <StudentProfilePage />,
            handle: { title: 'Профиль и настройки' },
          },
          { path: '/student/*', element: <ComingSoonPage /> },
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
          { path: '/mentor', element: <MentorDashboard />, handle: { greeting: true } },
          { path: '/mentor/requests', element: <MentorRequestsPage /> },
          { path: '/mentor/students', element: <MentorStudentsIndex /> },
          { path: '/mentor/students/:id', element: <MentorStudentPage /> },
          { path: '/mentor/calendar', element: <CalendarPage /> },
          {
            path: '/mentor/notifications',
            element: <NotificationsPage />,
            handle: { title: 'Уведомления' },
          },
          { path: '/mentor/chat', element: <ChatPage /> },
          { path: '/mentor/chat/:id', element: <ChatPage /> },
          { path: '/mentor/faq', element: <FaqPage /> },
          { path: '/mentor/profile', element: <MyProfilePage /> },
          { path: '/mentor/profile/programs', element: <ProgramsPage /> },
          { path: '/mentor/*', element: <ComingSoonPage /> },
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
          { path: '/curator', element: <CuratorPairsPage /> },
          { path: '/curator/matching', element: <CuratorMatchingPage /> },
          { path: '/curator/verify', element: <CuratorVerifyPage /> },
          { path: '/curator/*', element: <ComingSoonPage /> },
        ],
      },
    ],
  },

  { path: '*', element: <NotFoundPage /> },
])
