import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { ProjectInfo } from './types';
import OpenAI from 'openai';

export class ProjectAnalyzer {
  private openai: OpenAI | null = null;

 constructor() {
  const apiKey = (vscode.workspace.getConfiguration('postdevmanager').get('openaiApiKey') || 
                  process.env.OPENAI_API_KEY || '') as string;
  
  if (apiKey) {
    this.openai = new OpenAI({ apiKey });
  } else {
    console.warn('No OpenAI API key found. Tech stack detection will use fallback method.');
  }
}

  
  async analyzeWorkspace(): Promise<ProjectInfo[]> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) { return []; }

    const projects: ProjectInfo[] = [];

    for (const folder of workspaceFolders) {
      const projectInfo = await this.analyzeProject(folder.uri.fsPath);
      if (projectInfo) {
        projects.push(projectInfo);
      }
    }

    return projects;
  }

  async findProject(projectName: string): Promise<ProjectInfo | null> {
    const projects = await this.analyzeWorkspace();

    return projects.find(p =>
      p.name.toLowerCase().includes(projectName.toLowerCase()) ||
      projectName.toLowerCase().includes(p.name.toLowerCase())
    ) || null;
  }

  private async analyzeProject(projectPath: string): Promise<ProjectInfo | null> {
    try {
      const packageJsonPath = path.join(projectPath, 'package.json');
      const readmePath = path.join(projectPath, 'README.md');

      let packageJson: any = null;
      let readmeContent: string = '';

      if (fs.existsSync(packageJsonPath)) {
        const packageContent = fs.readFileSync(packageJsonPath, 'utf8');
        packageJson = JSON.parse(packageContent);
      }

      if (fs.existsSync(readmePath)) {
        readmeContent = fs.readFileSync(readmePath, 'utf8');
      }

      const stats = fs.statSync(projectPath);

      return {
        name: packageJson?.name || path.basename(projectPath),
        path: projectPath,
        techStack: await this.extractTechStack(packageJson, projectPath),
        description: packageJson?.description || this.extractDescriptionFromReadme(readmeContent) || 'No description available',
        features: this.extractFeaturesFromReadme(readmeContent),
        lastModified: stats.mtime,
        type: this.determineProjectType(packageJson, projectPath)
      };

    } catch (error) {
      console.error('Error analyzing project:', error);
      return null;
    }
  }

  private async extractTechStack(packageJson: any, projectPath: string): Promise<string[]> {
    try {
      // Use AI-powered detection if OpenAI is available
      if (this.openai) {
        const aiDetectedTech = await this.detectTechWithAI(projectPath, packageJson);
        if (aiDetectedTech.length > 0) {
          return aiDetectedTech;
        }
      }

      // Fallback to basic detection
      return this.fallbackTechDetection(packageJson, projectPath);
    } catch (error) {
      console.error('Tech detection failed, using fallback:', error);
      return this.fallbackTechDetection(packageJson, projectPath);
    }
  }

  private async detectTechWithAI(projectPath: string, packageJson: any): Promise<string[]> {
    if (!this.openai) {
      return [];
    }

    try {
      // Gather comprehensive project context
      const context = {
        dependencies: Object.keys(packageJson?.dependencies || {}),
        devDependencies: Object.keys(packageJson?.devDependencies || {}),
        files: this.getProjectFileTypes(projectPath),
        scripts: Object.keys(packageJson?.scripts || {}),
        configFiles: this.getConfigFiles(projectPath),
        projectName: packageJson?.name || path.basename(projectPath),
        packageDescription: packageJson?.description || ''
      };

      const prompt = `Analyze this software project and identify the main technologies/frameworks being used:

Project Name: ${context.projectName}
Description: ${context.packageDescription}

Dependencies: ${context.dependencies.join(', ')}
Dev Dependencies: ${context.devDependencies.join(', ')}
File Types Found: ${context.files.join(', ')}
NPM Scripts: ${context.scripts.join(', ')}
Config Files: ${context.configFiles.join(', ')}

Based on this information, identify the main technologies, frameworks, languages, and tools used in this project. Focus on the most important and recognizable ones that would be relevant for a developer's portfolio.

Return ONLY a comma-separated list of technology names (e.g., "React, TypeScript, Node.js, MongoDB, Express.js"). Keep it concise and accurate.`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 150,
        temperature: 0.3
      });
      
      const content = response.choices[0]?.message?.content?.trim();
      
      if (content) {
        const technologies = content
          .split(',')
          .map(tech => tech.trim())
          .filter(tech => tech.length > 0 && tech.length < 50)
          .slice(0, 8); // Limit to 8 technologies max

        return technologies;
      }

      return [];
    } catch (error) {
      console.error('AI tech detection error:', error);
      return [];
    }
  }

  private getProjectFileTypes(projectPath: string): string[] {
    const fileTypes = new Set<string>();
    const maxFiles = 50; // Limit for performance

    try {
      const files = fs.readdirSync(projectPath);
      let fileCount = 0;

      for (const file of files) {
        if (fileCount >= maxFiles) {
          break;
        }
        const filePath = path.join(projectPath, file);
        try {
          const stats = fs.statSync(filePath);
          
          if (stats.isFile()) {
            const ext = path.extname(file);
            if (ext) {
              fileTypes.add(ext);
            }
            fileCount++;
          }
        } catch (error) {
          // Skip files that can't be read
          continue;
        }
      }
    } catch (error) {
      console.error('Error reading project files:', error);
    }

    return Array.from(fileTypes);
  }

  private getConfigFiles(projectPath: string): string[] {
    const configFiles: string[] = [];
    const commonConfigFiles = [
      'package.json', 'tsconfig.json', 'next.config.js', 'vue.config.js',
      'angular.json', 'webpack.config.js', 'vite.config.js', 'tailwind.config.js',
      'prisma/schema.prisma', '.env', 'docker-compose.yml', 'Dockerfile',
      'gatsby-config.js', 'nuxt.config.js', 'svelte.config.js'
    ];

    for (const configFile of commonConfigFiles) {
      if (fs.existsSync(path.join(projectPath, configFile))) {
        configFiles.push(configFile);
      }
    }

    return configFiles;
  }

  private fallbackTechDetection(packageJson: any, projectPath: string): string[] {
    const techStack: string[] = [];

    if (packageJson) {
      const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies };

      // Most common technologies
      const techMap: { [key: string]: string } = {
        'react': 'React',
        'next': 'Next.js',
        'vue': 'Vue.js',
        '@vue/cli': 'Vue.js',
        'angular': 'Angular',
        '@angular/core': 'Angular',
        'typescript': 'TypeScript',
        'express': 'Express.js',
        'fastify': 'Fastify',
        'mongodb': 'MongoDB',
        'mongoose': 'MongoDB',
        'prisma': 'Prisma',
        'socket.io': 'WebSockets',
        'tailwindcss': 'Tailwind CSS',
        'sass': 'Sass',
        'webpack': 'Webpack',
        'vite': 'Vite',
        'electron': 'Electron'
      };

      Object.keys(dependencies).forEach(dep => {
        if (techMap[dep]) {
          techStack.push(techMap[dep]);
        }
      });
    }

    // Check for specific files
    if (fs.existsSync(path.join(projectPath, 'tsconfig.json'))) {
      if (!techStack.includes('TypeScript')) {
        techStack.push('TypeScript');
      }
    }

    return techStack.length > 0 ? techStack : ['JavaScript'];
  }

  private extractDescriptionFromReadme(readme: string): string {
    if (!readme) {
      return '';
    }
    // Look for description in first paragraph
    const lines = readme.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line && !line.startsWith('#') && line.length > 20) {
        return line.substring(0, 150);
      }
    }
    return '';
  }

  private extractFeaturesFromReadme(readme: string): string[] {
    if (!readme) {
      return [];
    }
    const features: string[] = [];
    const lines = readme.split('\n');
    let inFeatureSection = false;

    for (const line of lines) {
      const trimmed = line.trim();

      // Check if we're in features section
      if (trimmed.toLowerCase().includes('feature') && trimmed.startsWith('#')) {
        inFeatureSection = true;
        continue;
      }

      // Exit features section if we hit another section
      if (inFeatureSection && trimmed.startsWith('#')) {
        break;
      }

      // Extract bullet points
      if (inFeatureSection && (trimmed.startsWith('- ') || trimmed.startsWith('* '))) {
        features.push(trimmed.substring(2).trim());
      }
    }

    return features.slice(0, 5); // Limit to 5 features
  }

  private determineProjectType(packageJson: any, projectPath: string): ProjectInfo['type'] {
    if (packageJson?.bin) {
      return 'cli-tool';
    }
    if (packageJson?.dependencies?.react || packageJson?.dependencies?.['next']) {
      return 'web-app';
    }
    if (packageJson?.main && !packageJson?.dependencies?.express) {
      return 'library';
    }
    return 'other';
  }
}
