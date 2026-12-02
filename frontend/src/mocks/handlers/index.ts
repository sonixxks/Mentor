import { authHandlers } from './auth'
import { mentorHandlers } from './mentors'
import { profileHandlers } from './profiles'
import { requestHandlers } from './requests'
import { workspaceHandlers } from './workspaces'
import { curatorHandlers } from './curator'
import { packageHandlers } from './packages'
import { noteHandlers } from './notes'
import { notificationHandlers } from './notifications'

export const handlers = [
  ...authHandlers,
  ...profileHandlers,
  ...curatorHandlers,
  ...packageHandlers,
  ...noteHandlers,
  ...notificationHandlers,
  ...workspaceHandlers,
  ...mentorHandlers,
  ...requestHandlers,
]
