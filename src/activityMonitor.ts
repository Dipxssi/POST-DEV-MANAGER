import * as vscode from 'vscode';
import { Activity } from './types';
import * as fs from 'fs';
import * as path from 'path';

export class ActivityMonitor {
  private activities: Activity[] = [];
  private fileWatcher: vscode.FileSystemWatcher;

  constructor() {
    this.fileWatcher = vscode.workspace.createFileSystemWatcher('**/*');
    this.setupEventHandlers();
  }

  private setupEventHandlers() {
    this.fileWatcher.onDidChange(this.handleFileChange.bind(this));
    this.fileWatcher.onDidCreate(this.handleFileCreate.bind(this));
  }

  private async handleFileChange(uri: vscode.Uri) {
    const activity: Activity = {
      timestamp: new Date(),
      file: uri.fsPath,
      action: 'modified',
      language: this.getLanguageFromFile(uri.fsPath)
    };

    this.activities.push(activity);
    await this.saveActivityToFile(activity);
  }

  private async handleFileCreate(uri: vscode.Uri) {
    const activity: Activity = {
      timestamp: new Date(),
      file: uri.fsPath,
      action: 'created',
      language: this.getLanguageFromFile(uri.fsPath)
    };

    this.activities.push(activity);
    await this.saveActivityToFile(activity);
  }

  private getLanguageFromFile(filePath: string): string {
    const ext = path.extname(filePath);
    const langMap: { [key: string]: string } = {
      '.ts': 'TypeScript',
      '.js': 'JavaScript',
      '.tsx': 'React',
      '.jsx': 'React',
      '.py': 'Python',
      '.java': 'Java',
      '.cpp': 'C++',
      '.md': 'Markdown'
    };
    return langMap[ext] || 'Unknown';
  }

  private async saveActivityToFile(activity: Activity) {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      return;
    }
    const logPath = path.join(workspaceFolder.uri.fsPath, '.postdevmanager', 'activity.json');
    
    // Ensure directory exists
    const logDir = path.dirname(logPath);
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    // Read existing activities
    let existingActivities: Activity[] = [];
    if (fs.existsSync(logPath)) {
      const data = fs.readFileSync(logPath, 'utf8');
      existingActivities = JSON.parse(data);
    }

    // Add new activity
    existingActivities.push(activity);

    // Keep only last 100 activities
    if (existingActivities.length > 100) {
      existingActivities = existingActivities.slice(-100);
    }

    // Save back to file
    fs.writeFileSync(logPath, JSON.stringify(existingActivities, null, 2));
  }

  getTodaysActivities(): Activity[] {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return this.activities.filter(activity => 
      new Date(activity.timestamp) >= today
    );
  }
}
