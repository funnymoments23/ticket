import { Route, Routes } from 'react-router'
import { paths } from './auth/access.js'
import AppLayout from './components/AppLayout.jsx'
import RequireRole from './components/RequireRole.jsx'
import ReviewQueue from './pages/admin/ReviewQueue.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import EventDetail from './pages/EventDetail.jsx'
import Home from './pages/Home.jsx'
import EventForm from './pages/organizer/EventForm.jsx'
import EventList from './pages/organizer/EventList.jsx'
import Login from './pages/Login.jsx'
import MyOrders from './pages/MyOrders.jsx'
import NotFound from './pages/NotFound.jsx'
import OrderDetail from './pages/OrderDetail.jsx'
import Register from './pages/Register.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path={paths.home} element={<Home />} />
        <Route path={paths.event(':id')} element={<EventDetail />} />
        <Route path={paths.login} element={<Login />} />
        <Route path={paths.register} element={<Register />} />

        <Route element={<RequireRole roles={['BUYER']} />}>
          <Route path={paths.myOrders} element={<MyOrders />} />
          <Route path={paths.order(':id')} element={<OrderDetail />} />
          <Route path={paths.myTickets} element={<ComingSoon title="Vé của tôi" />} />
        </Route>

        <Route element={<RequireRole roles={['ORGANIZER']} />}>
          <Route path={paths.organizerEvents} element={<EventList />} />
          <Route path={paths.organizerEventNew} element={<EventForm />} />
          <Route path={paths.organizerEvent(':id')} element={<EventForm />} />
        </Route>

        <Route element={<RequireRole roles={['ADMIN']} />}>
          <Route path={paths.adminReview} element={<ReviewQueue />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
