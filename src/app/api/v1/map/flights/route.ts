import { NextRequest, NextResponse } from 'next/server';

const BACKEND_PORT = 3001;
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  
  // Build query string for backend (remove XTransformPort)
  const backendParams = new URLSearchParams();
  searchParams.forEach((value, key) => {
    if (key !== 'XTransformPort') {
      backendParams.set(key, value);
    }
  });
  
  const queryString = backendParams.toString();
  const backendUrl = `${BACKEND_URL}/v1/map/flights${queryString ? `?${queryString}` : ''}`;
  
  try {
    const response = await fetch(backendUrl, {
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      return NextResponse.json(
        { error: 'Backend service error' },
        { status: response.status }
      );
    }
    
    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Proxy error:', error);
    return NextResponse.json(
      { error: 'Failed to connect to backend service' },
      { status: 502 }
    );
  }
}
