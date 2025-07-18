import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Users, 
  ScanLine, 
  BarChart3, 
  Bell, 
  Settings,
  ArrowRight,
  Zap
} from "lucide-react";

// OSCAR Superhero SVG Component
const OSCARHero = () => (
  <div className="relative">
    {/* Background glow effect */}
    <div className="absolute inset-0 bg-gradient-to-r from-blue-400/20 to-red-400/20 rounded-full blur-xl scale-110"></div>
    
    {/* Hero figure */}
    <svg
      width="160"
      height="180"
      viewBox="0 0 200 220"
      className="relative z-10 mx-auto"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Cape */}
      <path
        d="M70 75 L50 180 L35 195 L25 180 L40 85 L70 75 Z"
        fill="#dc2626"
        className="animate-pulse"
      />
      <path
        d="M130 75 L150 180 L165 195 L175 180 L160 85 L130 75 Z"
        fill="#dc2626"
        className="animate-pulse"
      />
      
      {/* Body */}
      <ellipse cx="100" cy="125" rx="30" ry="40" fill="#2563eb"/>
      
      {/* Chest emblem background */}
      <ellipse cx="100" cy="110" rx="20" ry="20" fill="#fbbf24"/>
      
      {/* OSCAR "O" emblem */}
      <circle cx="100" cy="110" r="12" fill="#dc2626" stroke="#fbbf24" strokeWidth="2"/>
      <circle cx="100" cy="110" r="6" fill="none" stroke="#fbbf24" strokeWidth="2"/>
      
      {/* Head */}
      <circle cx="100" cy="55" r="22" fill="#fbbf24"/>
      
      {/* ENORMOUS Western Cowboy Hat */}
      {/* Hat brim - enormous */}
      <ellipse cx="100" cy="35" rx="80" ry="15" fill="#f5f5dc" stroke="#e6e6d4" strokeWidth="2"/>
      {/* Hat crown - bigger */}
      <ellipse cx="100" cy="18" rx="28" ry="20" fill="#f5f5dc" stroke="#e6e6d4" strokeWidth="2"/>
      <circle cx="100" cy="13" r="25" fill="#fffef7" stroke="#f5f5dc" strokeWidth="2"/>
      {/* Hat top - bigger */}
      <ellipse cx="100" cy="8" rx="20" ry="14" fill="#f5f5dc"/>
      
      {/* Hat band - bigger */}
      <ellipse cx="100" cy="25" rx="25" ry="4" fill="#8b4513"/>
      <circle cx="112" cy="25" r="2.5" fill="#ffd700"/>
      
      {/* SPP Logo on Hat */}
      <text x="85" y="18" fontSize="8" fontWeight="bold" fill="#2563eb">S</text>
      <text x="95" y="18" fontSize="8" fontWeight="bold" fill="#dc2626">P</text>
      <text x="105" y="18" fontSize="8" fontWeight="bold" fill="#2563eb">P</text>
      
      {/* Hat shadow under brim - enormous */}
      <ellipse cx="100" cy="33" rx="75" ry="6" fill="#e6e6d4" opacity="0.6"/>
      
      {/* Eyes */}
      <circle cx="92" cy="52" r="2" fill="#1f2937"/>
      <circle cx="108" cy="52" r="2" fill="#1f2937"/>
      
      {/* Smile */}
      <path d="M90 62 Q100 67 110 62" stroke="#1f2937" strokeWidth="2" fill="none"/>
      
      {/* Arms */}
      <ellipse cx="70" cy="100" rx="10" ry="25" fill="#2563eb" transform="rotate(-30 70 100)"/>
      <ellipse cx="130" cy="100" rx="10" ry="25" fill="#2563eb" transform="rotate(30 130 100)"/>
      
      {/* Legs */}
      <ellipse cx="88" cy="165" rx="10" ry="30" fill="#2563eb"/>
      <ellipse cx="112" cy="165" rx="10" ry="30" fill="#2563eb"/>
      
      {/* Boots */}
      <ellipse cx="88" cy="190" rx="12" ry="6" fill="#dc2626"/>
      <ellipse cx="112" cy="190" rx="12" ry="6" fill="#dc2626"/>
      
      {/* Power effects */}
      <g className="animate-pulse">
        <circle cx="70" cy="85" r="2" fill="#fbbf24" opacity="0.7"/>
        <circle cx="130" cy="88" r="2" fill="#fbbf24" opacity="0.7"/>
        <circle cx="65" cy="120" r="2" fill="#fbbf24" opacity="0.7"/>
        <circle cx="135" cy="115" r="2" fill="#fbbf24" opacity="0.7"/>
      </g>
    </svg>
  </div>
);

export default function Landing() {
  const oscarFeatures = [
    {
      icon: Users,
      title: "Online Collaboration",
      description: "Seamlessly connect your team anytime, anywhere",
      color: "bg-blue-500"
    },
    {
      icon: ScanLine,
      title: "Scanning Automation",
      description: "Efficiently capture and analyze data at scale",
      color: "bg-green-500"
    },
    {
      icon: BarChart3,
      title: "Centralized Reporting",
      description: "Real-time dashboards and insights in one place",
      color: "bg-purple-500"
    },
    {
      icon: Bell,
      title: "Actionable Alerts",
      description: "Instant notifications to keep teams informed and proactive",
      color: "bg-orange-500"
    },
    {
      icon: Settings,
      title: "Resource Management",
      description: "Organize tasks, assign roles, and streamline workflows",
      color: "bg-red-500"
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-red-50">
      {/* Header */}
      <div className="container mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          <img 
            src="https://cdn11.bigcommerce.com/s-js3ghti4c3/images/stencil/250x50/spp-logo-250x50_1708928977__12655.original.png" 
            alt="SuperPharmacyPlus Logo" 
            className="h-6 w-auto object-contain"
          />
          <Badge variant="outline" className="text-xs">
            <Zap className="w-3 h-3 mr-1" />
            Powered by OSCAR
          </Badge>
        </div>
      </div>

      {/* Hero Section */}
      <div className="container mx-auto px-6 py-6">
        <div className="text-center mb-8">
          {/* OSCAR Hero Character */}
          <OSCARHero />
          
          {/* Main Heading */}
          <div className="mt-4 mb-6">
            <h1 className="text-5xl font-bold bg-gradient-to-r from-blue-600 to-red-600 bg-clip-text text-transparent mb-2">
              OSCAR
            </h1>
            <p className="text-lg text-gray-600 mb-1">Your Warehouse Management Superhero</p>
            <p className="text-sm text-gray-500">Transforming fulfillment operations with superpowers</p>
          </div>

          {/* Call to Action */}
          <Button
            onClick={() => window.location.href = "/login"}
            size="lg"
            className="bg-gradient-to-r from-blue-600 to-red-600 hover:from-blue-700 hover:to-red-700 text-white font-semibold py-3 px-6 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 mb-6"
          >
            Enter OSCAR Command Center
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl mx-auto mb-6">
          {oscarFeatures.map((feature, index) => (
            <Card key={index} className="group hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1 border-0 shadow-sm">
              <CardContent className="p-4">
                <div className="flex items-start space-x-3">
                  <div className={`${feature.color} p-2 rounded-lg text-white group-hover:scale-110 transition-transform duration-300`}>
                    <feature.icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-sm mb-1 text-gray-800">
                      {feature.title}
                    </h3>
                    <p className="text-gray-600 text-xs leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Bottom Section */}
        <div className="text-center">
          <div className="inline-flex items-center space-x-2 bg-white/50 backdrop-blur-sm rounded-full px-4 py-2 border border-gray-200">
            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
            <span className="text-xs text-gray-600">System Ready • Authentication Required</span>
          </div>
        </div>
      </div>
    </div>
  );
}