# frozen_string_literal: true

require 'sketchup.rb'
require 'extensions.rb'

module Areabranca
  module Arqon
    unless file_loaded?(__FILE__)
      extension = SketchupExtension.new('Arqon', 'arqon/main')
      extension.description = 'Import offline .arq snapshots and inspect Arqon metadata.'
      extension.version = '1.0.0-rc.18.8.1'
      extension.creator = 'Areabranca'
      Sketchup.register_extension(extension, true)
      file_loaded(__FILE__)
    end
  end
end
