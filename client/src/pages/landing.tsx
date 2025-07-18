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
      
      {/* Flowing Hair (behind head) */}
      <path d="M78 50 Q68 40 72 58 Q70 65 76 68" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      <path d="M85 45 Q78 35 82 55 Q80 62 86 65" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      <path d="M115 45 Q122 35 118 55 Q120 62 114 65" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      <path d="M122 50 Q132 40 128 58 Q130 65 124 68" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      <path d="M88 40 Q85 32 90 48 Q88 55 92 58" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      <path d="M112 40 Q115 32 110 48 Q112 55 108 58" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      
      {/* Head */}
      <circle cx="100" cy="55" r="22" fill="#fbbf24"/>
      
      {/* Cowboy Hat */}
      <ellipse cx="100" cy="38" rx="32" ry="6" fill="#654321" stroke="#4a2c17" strokeWidth="1"/>
      <ellipse cx="100" cy="35" rx="16" ry="8" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      <circle cx="100" cy="33" r="13" fill="#a0522d" stroke="#8b4513" strokeWidth="1"/>
      
      {/* Hat band */}
      <ellipse cx="100" cy="38" rx="13" ry="2" fill="#654321"/>
      <circle cx="105" cy="38" r="1.5" fill="#fbbf24"/>
      
      {/* Flowing Hair (in front, flowing from under hat) */}
      <path d="M82 45 Q75 52 80 60 Q78 65 84 67" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      <path d="M118 45 Q125 52 120 60 Q122 65 116 67" fill="#8b4513" stroke="#654321" strokeWidth="1"/>
      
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