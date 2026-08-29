import { Route, Routes } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Home from "@/pages/Home";
import Analyze from "@/pages/Analyze";
import Results from "@/pages/Results";
import History from "@/pages/History";
import ModelPerformance from "@/pages/ModelPerformance";
import Training from "@/pages/Training";
import About from "@/pages/About";

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/analyze" element={<Analyze />} />
        <Route path="/results/:id" element={<Results />} />
        <Route path="/history" element={<History />} />
        <Route path="/performance" element={<ModelPerformance />} />
        <Route path="/training" element={<Training />} />
        <Route path="/about" element={<About />} />
      </Routes>
      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400">
        Room Tidiness Detector — Computer Vision university project. Built with React, FastAPI &amp; YOLO.
      </footer>
    </div>
  );
}
