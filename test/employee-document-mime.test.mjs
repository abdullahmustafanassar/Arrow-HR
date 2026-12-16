import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyEmployeeDocument as classify} from '../employee-document-mime.mjs';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8//8/AwMDEwMDAwMDAwAkBgMB/DXemwAAAABJRU5ErkJggg==','base64'), jpeg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==','base64'), pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
test('server-derived MIME allows PDF, PNG, JPG and JPEG',()=>{
 for(const [bytes,name,type,extension] of [[pdf,'file.pdf','application/pdf','pdf'],[png,'FILE.PNG','image/png','png'],[jpeg,'file.jpg','image/jpeg','jpg'],[jpeg,'file.jpeg','image/jpeg','jpg']]) assert.deepEqual(classify(bytes,name,type),{mime:type,extension});
 assert.equal(classify(png,'f.png','application/octet-stream').mime,'image/png');
});
test('type disagreement, unsupported names and incomplete files are rejected',()=>{
 for(const [b,n,m] of [[png,'f.pdf','application/pdf'],[jpeg,'f.jpeg','image/png'],[png,'../f.png','image/png'],[png,'f.png.exe','image/png'],[png.subarray(0,32),'f.png','image/png'],[jpeg.subarray(0,32),'f.jpg','image/jpeg'],[Buffer.from('%PDF-1.4\n'),'f.pdf','application/pdf']]) assert.equal(classify(b,n,m),null);
});
