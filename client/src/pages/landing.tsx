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
      width="200"
      height="240"
      viewBox="0 0 200 240"
      className="relative z-10 mx-auto"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Cape */}
      <path
        d="M70 80 L50 200 L35 220 L25 200 L40 90 L70 80 Z"
        fill="#dc2626"
        className="animate-pulse"
      />
      <path
        d="M130 80 L150 200 L165 220 L175 200 L160 90 L130 80 Z"
        fill="#dc2626"
        className="animate-pulse"
      />
      
      {/* Body */}
      <ellipse cx="100" cy="140" rx="35" ry="50" fill="#2563eb"/>
      
      {/* Chest emblem background */}
      <ellipse cx="100" cy="120" rx="25" ry="25" fill="#fbbf24"/>
      
      {/* OSCAR "O" emblem */}
      <circle cx="100" cy="120" r="15" fill="#dc2626" stroke="#fbbf24" strokeWidth="3"/>
      <circle cx="100" cy="120" r="8" fill="none" stroke="#fbbf24" strokeWidth="2"/>
      
      {/* Head */}
      <circle cx="100" cy="60" r="25" fill="#fbbf24"/>
      
      {/* Eyes */}
      <circle cx="92" cy="55" r="2" fill="#1f2937"/>
      <circle cx="108" cy="55" r="2" fill="#1f2937"/>
      
      {/* Smile */}
      <path d="M90 65 Q100 70 110 65" stroke="#1f2937" strokeWidth="2" fill="none"/>
      
      {/* Arms */}
      <ellipse cx="65" cy="110" rx="12" ry="30" fill="#2563eb" transform="rotate(-30 65 110)"/>
      <ellipse cx="135" cy="110" rx="12" ry="30" fill="#2563eb" transform="rotate(30 135 110)"/>
      
      {/* Legs */}
      <ellipse cx="85" cy="190" rx="12" ry="35" fill="#2563eb"/>
      <ellipse cx="115" cy="190" rx="12" ry="35" fill="#2563eb"/>
      
      {/* Boots */}
      <ellipse cx="85" cy="220" rx="15" ry="8" fill="#dc2626"/>
      <ellipse cx="115" cy="220" rx="15" ry="8" fill="#dc2626"/>
      
      {/* Power effects */}
      <g className="animate-pulse">
        <circle cx="70" cy="90" r="3" fill="#fbbf24" opacity="0.7"/>
        <circle cx="130" cy="95" r="2" fill="#fbbf24" opacity="0.7"/>
        <circle cx="60" cy="130" r="2" fill="#fbbf24" opacity="0.7"/>
        <circle cx="140" cy="125" r="3" fill="#fbbf24" opacity="0.7"/>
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
      <div className="container mx-auto px-6 py-8">
        <div className="flex items-center justify-between">
          <img 
            src="https://cdn11.bigcommerce.com/s-js3ghti4c3/images/stencil/250x50/spp-logo-250x50_1708928977__12655.original.png" 
            alt="SuperPharmacyPlus Logo" 
            className="h-8 w-auto object-contain"
          />
          <Badge variant="outline" className="text-sm">
            <Zap className="w-3 h-3 mr-1" />
            Powered by OSCAR
          </Badge>
        </div>
      </div>

      {/* Hero Section */}
      <div className="container mx-auto px-6 py-12">
        <div className="text-center mb-16">
          {/* OSCAR Hero Character */}
          <OSCARHero />
          
          {/* Main Heading */}
          <div className="mt-8 mb-6">
            <h1 className="text-6xl font-bold bg-gradient-to-r from-blue-600 to-red-600 bg-clip-text text-transparent mb-4">
              OSCAR
            </h1>
            <p className="text-xl text-gray-600 mb-2">Your Warehouse Management Superhero</p>
            <p className="text-lg text-gray-500">Transforming fulfillment operations with superpowers</p>
          </div>

          {/* Call to Action */}
          <Button
            onClick={() => window.location.href = "/login"}
            size="lg"
            className="bg-gradient-to-r from-blue-600 to-red-600 hover:from-blue-700 hover:to-red-700 text-white font-semibold py-4 px-8 rounded-xl text-lg shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105"
          >
            Enter OSCAR Command Center
            <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
        </div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {oscarFeatures.map((feature, index) => (
            <Card key={index} className="group hover:shadow-lg transition-all duration-300 transform hover:-translate-y-2 border-0 shadow-md">
              <CardContent className="p-6">
                <div className="flex items-start space-x-4">
                  <div className={`${feature.color} p-3 rounded-lg text-white group-hover:scale-110 transition-transform duration-300`}>
                    <feature.icon className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-lg mb-2 text-gray-800">
                      {feature.title}
                    </h3>
                    <p className="text-gray-600 text-sm leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Bottom Section */}
        <div className="text-center mt-16">
          <div className="inline-flex items-center space-x-2 bg-white/50 backdrop-blur-sm rounded-full px-6 py-3 border border-gray-200">
            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
            <span className="text-sm text-gray-600">System Ready • Authentication Required</span>
          </div>
        </div>
      </div>
    </div>
  );
}